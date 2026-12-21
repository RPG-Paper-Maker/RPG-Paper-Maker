/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { CSSProperties, PointerEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
	MdClose,
	MdDragIndicator,
	MdOutlineCropFree,
	MdOutlineGridView,
	MdOutlineViewColumn,
	MdOutlineViewList,
	MdTune,
} from 'react-icons/md';
import { INPUT_TYPE_WIDTH } from '../../common';
import {
	createPluginLayoutNode,
	getDefaultPluginLayoutIndexes,
	indexesToPluginLayout,
	PLUGIN_LAYOUT_KIND,
	PLUGIN_LAYOUT_MAX_GRID_COLUMNS,
	PluginLayoutNode,
	ResolvedPluginLayoutNode,
	resolvePluginLayout,
} from '../../core/PluginLayout';
import { Model } from '../../Editor';
import '../../styles/PluginLayout.css';
import Button from '../Button';
import Flex from '../Flex';
import InputNumber from '../InputNumber';
import InputText from '../InputText';
import PluginParametersLayout from '../panels/plugins/PluginParametersLayout';
import Tab from '../Tab';
import Dialog from './Dialog';
import FooterCancelOK from './footers/FooterCancelOK';

type EditorNode = {
	uid: number;
	kind: PLUGIN_LAYOUT_KIND | null;
	parameters?: number[];
	children?: EditorNode[];
	title?: string;
	columns?: number;
};

type DropTarget = { type: 'container' | 'form'; uid: number; index: number };

const getTargetKey = (target: DropTarget) => `${target.type}-${target.uid}-${target.index}`;

const AUTO_SCROLL_ZONE = 60;
const AUTO_SCROLL_SPEED = 12;
const AUTO_SCROLL_DELAY = 300;
const AUTO_SCROLL_SIDE_TOLERANCE = 100;
const AUTO_SCROLL_MAX_RATIO = 3;
const DRAG_THRESHOLD = 4;

type DragPayload =
	| { type: 'new'; kind: PLUGIN_LAYOUT_KIND }
	| { type: 'node'; uid: number }
	| { type: 'parameter'; formUid: number; position: number };

const KINDS = [PLUGIN_LAYOUT_KIND.FORM, PLUGIN_LAYOUT_KIND.ROW, PLUGIN_LAYOUT_KIND.GRID, PLUGIN_LAYOUT_KIND.GROUPBOX];

const KIND_ICONS: Record<PLUGIN_LAYOUT_KIND, ReactNode> = {
	[PLUGIN_LAYOUT_KIND.FORM]: <MdOutlineViewList />,
	[PLUGIN_LAYOUT_KIND.ROW]: <MdOutlineViewColumn />,
	[PLUGIN_LAYOUT_KIND.GRID]: <MdOutlineGridView />,
	[PLUGIN_LAYOUT_KIND.GROUPBOX]: <MdOutlineCropFree />,
	[PLUGIN_LAYOUT_KIND.PARAMETER]: <MdTune />,
};

const KIND_LABELS: Record<PLUGIN_LAYOUT_KIND, string> = {
	[PLUGIN_LAYOUT_KIND.FORM]: 'layout.form',
	[PLUGIN_LAYOUT_KIND.ROW]: 'layout.row',
	[PLUGIN_LAYOUT_KIND.GRID]: 'layout.grid',
	[PLUGIN_LAYOUT_KIND.GROUPBOX]: 'layout.groupbox',
	[PLUGIN_LAYOUT_KIND.PARAMETER]: 'layout.parameter',
};

const toEditorRoot = (nodes: ResolvedPluginLayoutNode[], uid: { i: number }): EditorNode => {
	const convert = (node: ResolvedPluginLayoutNode): EditorNode => ({
		...node,
		uid: uid.i++,
		parameters: node.parameters ? [...node.parameters] : undefined,
		children: node.children ? node.children.map(convert) : undefined,
	});
	return { uid: 0, kind: null, children: nodes.map(convert) };
};

const fromEditorNodes = (nodes: EditorNode[]): ResolvedPluginLayoutNode[] =>
	nodes.map((node) => {
		const kind = node.kind!;
		switch (kind) {
			case PLUGIN_LAYOUT_KIND.FORM:
			case PLUGIN_LAYOUT_KIND.PARAMETER:
				return { kind, parameters: [...(node.parameters ?? [])] };
			case PLUGIN_LAYOUT_KIND.GRID:
				return { kind, columns: node.columns, children: fromEditorNodes(node.children ?? []) };
			case PLUGIN_LAYOUT_KIND.GROUPBOX:
				return { kind, title: node.title, children: fromEditorNodes(node.children ?? []) };
			default:
				return { kind, children: fromEditorNodes(node.children ?? []) };
		}
	});

const findNode = (node: EditorNode, uid: number): EditorNode | null => {
	if (node.uid === uid) {
		return node;
	}
	for (const child of node.children ?? []) {
		const found = findNode(child, uid);
		if (found) {
			return found;
		}
	}
	return null;
};

const findParent = (node: EditorNode, uid: number): { parent: EditorNode; index: number } | null => {
	const children = node.children ?? [];
	const index = children.findIndex((child) => child.uid === uid);
	if (index !== -1) {
		return { parent: node, index };
	}
	for (const child of children) {
		const found = findParent(child, uid);
		if (found) {
			return found;
		}
	}
	return null;
};

const collectParameters = (node: EditorNode, set: Set<number>) => {
	for (const index of node.parameters ?? []) {
		set.add(index);
	}
	for (const child of node.children ?? []) {
		collectParameters(child, set);
	}
};

const findLastForm = (node: EditorNode): EditorNode | null => {
	const children = node.children ?? [];
	for (let i = children.length - 1; i >= 0; i--) {
		if (children[i].kind === PLUGIN_LAYOUT_KIND.FORM) {
			return children[i];
		}
		const found = findLastForm(children[i]);
		if (found) {
			return found;
		}
	}
	return null;
};

type Props = {
	plugin: Model.Plugin;
	setIsOpen: (b: boolean) => void;
	onAccept: (layout: PluginLayoutNode[] | null) => void;
};

function DialogPluginLayout({ plugin, setIsOpen, onAccept }: Props) {
	const { t } = useTranslation();

	const uidRef = useRef({ i: 1 });
	const dragRef = useRef<DragPayload | null>(null);

	const [previewParameters] = useState(() =>
		plugin.parameters.map((parameter, index) => {
			const copy = parameter.clone();
			copy.defaultParameter = parameter.defaultParameter ?? plugin.defaultParameters[index];
			return copy;
		}),
	);
	const [root, setRoot] = useState<EditorNode>(() =>
		toEditorRoot(resolvePluginLayout(plugin.layout, plugin.parameters), uidRef.current),
	);
	const [isDefault, setIsDefault] = useState(plugin.layout === null);
	const [isDragging, setIsDragging] = useState(false);
	const [dropTarget, setDropTarget] = useState<string | null>(null);

	const editorRef = useRef<HTMLDivElement>(null);
	const targetRef = useRef<DropTarget | null>(null);
	const pointerRef = useRef<{ x: number; y: number } | null>(null);
	const frameRef = useRef<number | null>(null);
	const autoScrollStateRef = useRef({ start: 0, armed: false });
	const floatRef = useRef<HTMLDivElement>(null);
	const didDragRef = useRef(false);
	const listenersRef = useRef<{
		move: (e: globalThis.PointerEvent) => void;
		up: (e: globalThis.PointerEvent) => void;
		key: (e: KeyboardEvent) => void;
	} | null>(null);

	const layout = useMemo(
		() => indexesToPluginLayout(fromEditorNodes(root.children ?? []), plugin.parameters),
		[root],
	);

	const update = (mutate: (draft: EditorNode) => boolean | void) => {
		const draft = structuredClone(root);
		if (mutate(draft) === false) {
			return;
		}
		const placed = new Set<number>();
		collectParameters(draft, placed);
		const missing = plugin.parameters.map((_, i) => i).filter((i) => !placed.has(i));
		if (missing.length > 0) {
			const lastForm = findLastForm(draft);
			if (lastForm) {
				lastForm.parameters!.push(...missing);
			} else {
				draft.children!.push({ uid: uidRef.current.i++, kind: PLUGIN_LAYOUT_KIND.FORM, parameters: missing });
			}
		}
		setRoot(draft);
		setIsDefault(false);
	};

	const createEditorNode = (kind: PLUGIN_LAYOUT_KIND): EditorNode => ({
		...createPluginLayoutNode(kind),
		uid: uidRef.current.i++,
		children: kind === PLUGIN_LAYOUT_KIND.FORM ? undefined : [],
	});

	const handleAddKind = (kind: PLUGIN_LAYOUT_KIND) => {
		update((draft) => {
			draft.children!.push(createEditorNode(kind));
		});
	};

	const handleReset = () => {
		setRoot(toEditorRoot(getDefaultPluginLayoutIndexes(plugin.parameters.length), uidRef.current));
		setIsDefault(true);
	};

	const handleDelete = (uid: number) => {
		update((draft) => {
			const found = findParent(draft, uid);
			if (!found) {
				return false;
			}
			found.parent.children!.splice(found.index, 1);
		});
	};

	const handleChangeNode = (uid: number, patch: Partial<EditorNode>) => {
		update((draft) => {
			const node = findNode(draft, uid);
			if (!node) {
				return false;
			}
			Object.assign(node, patch);
		});
	};

	const autoScroll = () => {
		const editor = editorRef.current;
		const pointer = pointerRef.current;
		if (editor && pointer && dragRef.current) {
			const rect = editor.getBoundingClientRect();
			const zone = Math.min(AUTO_SCROLL_ZONE, rect.height / 4);
			const state = autoScrollStateRef.current;
			if (
				!state.armed &&
				performance.now() - state.start >= AUTO_SCROLL_DELAY &&
				pointer.x >= rect.left &&
				pointer.x <= rect.right &&
				pointer.y >= rect.top + zone &&
				pointer.y <= rect.bottom - zone
			) {
				state.armed = true;
			}
			if (
				state.armed &&
				pointer.x >= rect.left - AUTO_SCROLL_SIDE_TOLERANCE &&
				pointer.x <= rect.right + AUTO_SCROLL_SIDE_TOLERANCE
			) {
				let ratio = 0;
				if (pointer.y < rect.top + zone) {
					ratio = -(rect.top + zone - pointer.y) / zone;
				} else if (pointer.y > rect.bottom - zone) {
					ratio = (pointer.y - (rect.bottom - zone)) / zone;
				}
				if (ratio !== 0) {
					editor.scrollTop +=
						Math.sign(ratio) *
						Math.ceil(Math.min(Math.abs(ratio), AUTO_SCROLL_MAX_RATIO) * AUTO_SCROLL_SPEED);
				}
			}
			setTarget(resolveTarget(pointer.x, pointer.y));
		}
		frameRef.current = requestAnimationFrame(autoScroll);
	};

	const stopAutoScroll = () => {
		if (frameRef.current !== null) {
			cancelAnimationFrame(frameRef.current);
			frameRef.current = null;
		}
		pointerRef.current = null;
		const listeners = listenersRef.current;
		if (listeners) {
			document.removeEventListener('pointermove', listeners.move);
			document.removeEventListener('pointerup', listeners.up);
			document.removeEventListener('pointercancel', listeners.up);
			document.removeEventListener('keydown', listeners.key);
			listenersRef.current = null;
		}
		document.body.classList.remove('pluginLayoutDraggingCursor');
	};

	const setTarget = (target: DropTarget | null) => {
		targetRef.current = target;
		const key = target ? getTargetKey(target) : null;
		setDropTarget((previous) => (previous === key ? previous : key));
	};

	const moveFloat = (x: number, y: number) => {
		if (floatRef.current) {
			floatRef.current.style.left = `${x + 14}px`;
			floatRef.current.style.top = `${y + 10}px`;
		}
	};

	const endDrag = () => {
		dragRef.current = null;
		stopAutoScroll();
		setIsDragging(false);
		setTarget(null);
	};

	const startPointer = (e: PointerEvent, payload: DragPayload) => {
		if (e.button !== 0) {
			return;
		}
		e.stopPropagation();
		e.preventDefault();
		stopAutoScroll();
		didDragRef.current = false;
		const start = { x: e.clientX, y: e.clientY };
		const move = (event: globalThis.PointerEvent) => {
			pointerRef.current = { x: event.clientX, y: event.clientY };
			if (!dragRef.current) {
				if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_THRESHOLD) {
					return;
				}
				dragRef.current = payload;
				didDragRef.current = true;
				autoScrollStateRef.current = { start: performance.now(), armed: false };
				document.body.classList.add('pluginLayoutDraggingCursor');
				setIsDragging(true);
				frameRef.current = requestAnimationFrame(autoScroll);
			}
			moveFloat(event.clientX, event.clientY);
			setTarget(resolveTarget(event.clientX, event.clientY));
		};
		const up = () => {
			if (dragRef.current) {
				performDrop();
			}
			endDrag();
		};
		const key = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				endDrag();
			}
		};
		listenersRef.current = { move, up, key };
		document.addEventListener('pointermove', move);
		document.addEventListener('pointerup', up);
		document.addEventListener('pointercancel', up);
		document.addEventListener('keydown', key);
	};

	useEffect(() => stopAutoScroll, []);

	const isNoopTarget = (target: DropTarget) => {
		const payload = dragRef.current;
		if (payload?.type === 'node' && target.type === 'container') {
			const found = findParent(root, payload.uid);
			return (
				!!found &&
				found.parent.uid === target.uid &&
				(found.index === target.index || found.index + 1 === target.index)
			);
		}
		if (payload?.type === 'parameter' && target.type === 'form') {
			return (
				payload.formUid === target.uid &&
				(payload.position === target.index || payload.position + 1 === target.index)
			);
		}
		return false;
	};

	const ghostKey = dropTarget && targetRef.current && !isNoopTarget(targetRef.current) ? dropTarget : null;

	const canDropInContainer = (parentUid: number) => {
		const payload = dragRef.current;
		if (!payload) {
			return false;
		}
		if (payload.type === 'node') {
			const source = findNode(root, payload.uid);
			return !!source && !findNode(source, parentUid);
		}
		return true;
	};

	const getDraggedParameterIndex = (): number | undefined => {
		const payload = dragRef.current;
		if (payload?.type === 'parameter') {
			return findNode(root, payload.formUid)?.parameters?.[payload.position];
		}
		if (payload?.type === 'node') {
			const node = findNode(root, payload.uid);
			if (node?.kind === PLUGIN_LAYOUT_KIND.PARAMETER) {
				return node.parameters?.[0];
			}
		}
		return undefined;
	};

	const isDraggingParameter = () => getDraggedParameterIndex() !== undefined;

	const resolveElement = (element: HTMLElement, x: number, y: number): DropTarget | 'keep' | null => {
		const data = element.dataset;
		const rect = element.getBoundingClientRect();
		const isBefore = (horizontal: boolean) =>
			horizontal ? x < rect.left + rect.width / 2 : y < rect.top + rect.height / 2;
		switch (data.dnd) {
			case 'ghost':
				return 'keep';
			case 'chip': {
				if (isDraggingParameter()) {
					const position = Number(data.position);
					return { type: 'form', uid: Number(data.form), index: isBefore(false) ? position : position + 1 };
				}
				return null;
			}
			case 'body': {
				const uid = Number(data.uid);
				const node = findNode(root, uid);
				if (!node) {
					return null;
				}
				if (node.kind === PLUGIN_LAYOUT_KIND.FORM) {
					return isDraggingParameter() ? { type: 'form', uid, index: node.parameters!.length } : null;
				}
				return canDropInContainer(uid) ? { type: 'container', uid, index: node.children!.length } : null;
			}
			case 'node': {
				const uid = Number(data.uid);
				const node = findNode(root, uid);
				if (!node) {
					return null;
				}
				if (node.kind === PLUGIN_LAYOUT_KIND.FORM && isDraggingParameter()) {
					return { type: 'form', uid, index: node.parameters!.length };
				}
				const parentUid = Number(data.parent);
				if (canDropInContainer(parentUid)) {
					const index = Number(data.index);
					return {
						type: 'container',
						uid: parentUid,
						index: isBefore(data.horizontal === '1') ? index : index + 1,
					};
				}
				return null;
			}
		}
		return null;
	};

	const resolveTarget = (x: number, y: number): DropTarget | null => {
		const editor = editorRef.current;
		const element = document.elementFromPoint(x, y);
		if (!editor || !element || !editor.contains(element)) {
			return null;
		}
		let current: HTMLElement | null = element as HTMLElement;
		while (current && current !== editor) {
			if (current.dataset.dnd) {
				const result = resolveElement(current, x, y);
				if (result === 'keep') {
					return targetRef.current;
				}
				if (result) {
					return result;
				}
			}
			current = current.parentElement;
		}
		return canDropInContainer(root.uid) ? { type: 'container', uid: root.uid, index: root.children!.length } : null;
	};

	const dropInContainer = (parentUid: number, index: number) => {
		const payload = dragRef.current;
		if (!payload || !canDropInContainer(parentUid)) {
			return;
		}
		update((draft) => {
			let node: EditorNode;
			let targetIndex = index;
			if (payload.type === 'new') {
				node = createEditorNode(payload.kind);
			} else if (payload.type === 'node') {
				const found = findParent(draft, payload.uid);
				if (!found) {
					return false;
				}
				if (found.parent.uid === parentUid) {
					if (found.index === index || found.index + 1 === index) {
						return false;
					}
					if (found.index < index) {
						targetIndex--;
					}
				}
				node = found.parent.children!.splice(found.index, 1)[0];
			} else {
				const source = findNode(draft, payload.formUid);
				if (!source) {
					return false;
				}
				const [parameterIndex] = source.parameters!.splice(payload.position, 1);
				node = { uid: uidRef.current.i++, kind: PLUGIN_LAYOUT_KIND.PARAMETER, parameters: [parameterIndex] };
			}
			const parent = findNode(draft, parentUid);
			if (!parent) {
				return false;
			}
			parent.children!.splice(targetIndex, 0, node);
		});
	};

	const dropInForm = (formUid: number, index: number) => {
		const payload = dragRef.current;
		if (payload?.type === 'node') {
			update((draft) => {
				const found = findParent(draft, payload.uid);
				const target = findNode(draft, formUid);
				const node = found?.parent.children![found.index];
				if (!found || !target || node?.kind !== PLUGIN_LAYOUT_KIND.PARAMETER) {
					return false;
				}
				found.parent.children!.splice(found.index, 1);
				target.parameters!.splice(index, 0, ...(node.parameters ?? []));
			});
			return;
		}
		if (!payload || payload.type !== 'parameter') {
			return;
		}
		update((draft) => {
			const source = findNode(draft, payload.formUid);
			const target = findNode(draft, formUid);
			if (!source || !target) {
				return false;
			}
			let targetIndex = index;
			if (source === target) {
				if (payload.position === index || payload.position + 1 === index) {
					return false;
				}
				if (payload.position < index) {
					targetIndex--;
				}
			}
			const [parameterIndex] = source.parameters!.splice(payload.position, 1);
			target.parameters!.splice(targetIndex, 0, parameterIndex);
		});
	};

	const performDrop = () => {
		const target = targetRef.current;
		if (target?.type === 'container') {
			dropInContainer(target.uid, target.index);
		} else if (target?.type === 'form') {
			dropInForm(target.uid, target.index);
		}
	};

	const getDragLabel = () => {
		const payload = dragRef.current;
		if (!payload) {
			return '';
		}
		const parameterIndex = getDraggedParameterIndex();
		if (parameterIndex !== undefined) {
			return plugin.parameters[parameterIndex].name;
		}
		const source = payload.type === 'node' ? findNode(root, payload.uid) : null;
		const kind = payload.type === 'new' ? payload.kind : source?.kind;
		return kind ? `${t(KIND_LABELS[kind])}${source?.title ? ` - ${source.title}` : ''}` : '';
	};

	const renderPlaceholder = (target: DropTarget, text: string) => (
		<div
			key={getTargetKey(target)}
			className={`pluginLayoutPlaceholder${dropTarget === getTargetKey(target) ? ' active' : ''}`}
		>
			{text}
		</div>
	);

	const renderGhost = () => {
		const payload = dragRef.current;
		if (!payload) {
			return null;
		}
		const parameterIndex = getDraggedParameterIndex();
		if (parameterIndex !== undefined) {
			return (
				<div key='ghost' className='pluginLayoutChip pluginLayoutGhost' data-dnd='ghost'>
					<MdDragIndicator />
					<span>{plugin.parameters[parameterIndex].name}</span>
				</div>
			);
		}
		const source = payload.type === 'node' ? findNode(root, payload.uid) : null;
		const kind = payload.type === 'new' ? payload.kind : source?.kind;
		if (!kind) {
			return null;
		}
		return (
			<div key='ghost' className={`pluginLayoutEditorNode pluginLayoutGhost ${kind}`} data-dnd='ghost'>
				<div className='pluginLayoutEditorHeader'>
					<div className='pluginLayoutEditorHandle'>
						<MdDragIndicator />
						{KIND_ICONS[kind]}
						<span>{t(KIND_LABELS[kind])}</span>
					</div>
					{source?.title && <span>{source.title}</span>}
				</div>
			</div>
		);
	};

	const isGhostAt = (target: DropTarget) => ghostKey !== null && ghostKey === getTargetKey(target);

	const renderChildren = (parent: EditorNode, horizontal: boolean) => {
		const children = parent.children ?? [];
		if (children.length === 0) {
			const target: DropTarget = { type: 'container', uid: parent.uid, index: 0 };
			return isGhostAt(target) ? renderGhost() : renderPlaceholder(target, t('layout.drop.elements.here'));
		}
		const items: ReactNode[] = [];
		children.forEach((child, index) => {
			if (isGhostAt({ type: 'container', uid: parent.uid, index })) {
				items.push(renderGhost());
			}
			items.push(renderNode(child, parent, horizontal, index));
		});
		if (isGhostAt({ type: 'container', uid: parent.uid, index: children.length })) {
			items.push(renderGhost());
		}
		return items;
	};

	const renderFormParameters = (form: EditorNode) => {
		const indexes = form.parameters ?? [];
		if (indexes.length === 0) {
			const target: DropTarget = { type: 'form', uid: form.uid, index: 0 };
			return isGhostAt(target) ? renderGhost() : renderPlaceholder(target, t('layout.drop.parameters.here'));
		}
		const items: ReactNode[] = [];
		indexes.forEach((parameterIndex, position) => {
			if (isGhostAt({ type: 'form', uid: form.uid, index: position })) {
				items.push(renderGhost());
			}
			items.push(
				<div
					key={`chip-${parameterIndex}`}
					className='pluginLayoutChip'
					data-dnd='chip'
					data-form={form.uid}
					data-position={position}
					onPointerDown={(e) => startPointer(e, { type: 'parameter', formUid: form.uid, position })}
				>
					<MdDragIndicator />
					<span>{plugin.parameters[parameterIndex].name}</span>
				</div>,
			);
		});
		if (isGhostAt({ type: 'form', uid: form.uid, index: indexes.length })) {
			items.push(renderGhost());
		}
		return items;
	};

	const renderNode = (node: EditorNode, parent: EditorNode, parentHorizontal: boolean, index: number): ReactNode => {
		const kind = node.kind!;
		if (kind === PLUGIN_LAYOUT_KIND.PARAMETER) {
			const parameterIndex = node.parameters?.[0];
			return (
				<div
					key={node.uid}
					className='pluginLayoutEditorNode parameter'
					data-dnd='node'
					data-uid={node.uid}
					data-parent={parent.uid}
					data-index={index}
					data-horizontal={parentHorizontal ? '1' : '0'}
					onPointerDown={(e) => startPointer(e, { type: 'node', uid: node.uid })}
				>
					<MdDragIndicator />
					{KIND_ICONS[kind]}
					<span>{parameterIndex === undefined ? '' : plugin.parameters[parameterIndex].name}</span>
				</div>
			);
		}
		const isForm = kind === PLUGIN_LAYOUT_KIND.FORM;
		const isGrid = kind === PLUGIN_LAYOUT_KIND.GRID;
		const horizontal = kind === PLUGIN_LAYOUT_KIND.ROW || isGrid;
		return (
			<div
				key={node.uid}
				className={`pluginLayoutEditorNode ${kind}`}
				data-dnd='node'
				data-uid={node.uid}
				data-parent={parent.uid}
				data-index={index}
				data-horizontal={parentHorizontal ? '1' : '0'}
			>
				<div className='pluginLayoutEditorHeader'>
					<div
						className='pluginLayoutEditorHandle'
						onPointerDown={(e) => startPointer(e, { type: 'node', uid: node.uid })}
					>
						<MdDragIndicator />
						{KIND_ICONS[kind]}
						<span>{t(KIND_LABELS[kind])}</span>
					</div>
					{kind === PLUGIN_LAYOUT_KIND.GROUPBOX && (
						<InputText
							value={node.title ?? ''}
							onChange={(title) => handleChangeNode(node.uid, { title })}
							widthType={INPUT_TYPE_WIDTH.FILL}
						/>
					)}
					{kind === PLUGIN_LAYOUT_KIND.GRID && (
						<Flex spaced centerV>
							{t('columns')}:
							<InputNumber
								value={node.columns ?? 2}
								onChange={(columns) => handleChangeNode(node.uid, { columns })}
								min={1}
								max={PLUGIN_LAYOUT_MAX_GRID_COLUMNS}
							/>
						</Flex>
					)}
					<Flex one />
					<div
						className='pluginLayoutEditorDelete'
						title={t('delete')}
						onClick={() => handleDelete(node.uid)}
					>
						<MdClose />
					</div>
				</div>
				<div
					className={`pluginLayoutEditorBody ${isGrid ? 'grid' : horizontal ? 'horizontal' : 'vertical'}`}
					style={isGrid ? ({ '--plugin-layout-columns': node.columns ?? 2 } as CSSProperties) : undefined}
					data-dnd='body'
					data-uid={node.uid}
				>
					{isForm ? renderFormParameters(node) : renderChildren(node, horizontal)}
				</div>
			</div>
		);
	};

	const handleAccept = () => {
		onAccept(isDefault ? null : layout);
		setIsOpen(false);
	};

	const handleReject = () => {
		setIsOpen(false);
	};

	return (
		<Dialog
			title={`${t('parameters.layout')} - ${plugin.name}`}
			isOpen
			footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
			onClose={handleReject}
			initialWidth={window.innerWidth <= 1000 ? '100%' : 'calc(100% - 50px)'}
			initialHeight='calc(100% - 50px)'
		>
			<div className='pluginLayoutDialogBody'>
				<Tab
					titles={Model.Base.mapListIndex([t('layout.editor'), t('preview')])}
					contents={[
						<Flex key={0} column spacedLarge fillWidth fillHeight>
							<Flex spaced centerV wrap>
								{KINDS.map((kind) => (
									<div
										key={kind}
										className='pluginLayoutPaletteItem'
										title={t('layout.palette.tooltip')}
										onPointerDown={(e) => startPointer(e, { type: 'new', kind })}
										onClick={() => {
											if (didDragRef.current) {
												didDragRef.current = false;
												return;
											}
											handleAddKind(kind);
										}}
									>
										{KIND_ICONS[kind]}
										{t(KIND_LABELS[kind])}
									</div>
								))}
								<Flex one />
								<span className='textSmallDetail'>
									{isDefault ? t('default.layout') : t('custom.layout')}
								</span>
								<Button onClick={handleReset} disabled={isDefault}>
									{t('reset.to.default')}
								</Button>
							</Flex>
							<div ref={editorRef} className={`pluginLayoutEditor${isDragging ? ' dragging' : ''}`}>
								<div className='pluginLayoutEditorBody vertical' data-dnd='body' data-uid={root.uid}>
									{renderChildren(root, false)}
								</div>
							</div>
						</Flex>,
						<Flex key={1} column fillWidth fillHeight>
							<div className='pluginLayoutPreview'>
								<PluginParametersLayout
									parameters={previewParameters}
									defaultParameters={plugin.defaultParameters}
									layout={layout}
								/>
							</div>
						</Flex>,
					]}
					padding
					lazyLoadingContent
					hideScroll
				/>
			</div>
			{isDragging &&
				createPortal(
					<div
						ref={floatRef}
						className='pluginLayoutDragFloat'
						style={{ left: (pointerRef.current?.x ?? 0) + 14, top: (pointerRef.current?.y ?? 0) + 10 }}
					>
						{getDragLabel()}
					</div>,
					document.body,
				)}
		</Dialog>
	);
}

export default DialogPluginLayout;
