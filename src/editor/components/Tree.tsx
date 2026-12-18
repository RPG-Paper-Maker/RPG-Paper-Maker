/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { CSSProperties, ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import {
	ArrayUtils,
	CONTEXT_MENU_ITEM_KIND,
	INPUT_TYPE_WIDTH,
	KEY,
	MenuItemType,
	RPM,
	SPECIAL_KEY,
	Utils,
} from '../common';
import { Node } from '../core/Node';
import { Model } from '../Editor';
import useStateString from '../hooks/useStateString';
import { Inputs } from '../managers';
import { Localization, MapObjectCommand } from '../models';
import { DIALOG_OPTIONS } from '../models/Base';
import { RootState, setCopiedItems } from '../store';
import '../styles/Tree.css';
import ContextMenu from './ContextMenu';
import DialogUpdateID from './dialogs/DialogUpdateID';
import DialogUpdateListSize from './dialogs/DialogUpdateListSize';
import Flex from './Flex';
import InputLocalization from './InputLocalization';
import InputText from './InputText';
import TreeItem, { TreeRowAction } from './TreeItem';

type Props = {
	list: Node[];
	constructorType?: typeof Model.Base;
	defaultNewModel?: Model.Base;
	cannotAdd?: boolean;
	cannotEdit?: boolean;
	cannotDragDrop?: boolean;
	cannotUpdateListSize?: boolean;
	cannotDelete?: boolean;
	cannotClear?: boolean;
	canDelete?: (node: Node | null) => boolean;
	canEditName?: (node: Node) => boolean;
	canBeEmpty?: boolean;
	canForcePasteAdd?: boolean;
	canDisable?: boolean;
	doNotGenerateIDOnPaste?: boolean;
	doNotShowID?: boolean;
	showEditName?: boolean;
	multipleLevels?: boolean;
	showLineNumbers?: boolean;
	contextMenuItems?: (CONTEXT_MENU_ITEM_KIND | MenuItemType)[];
	defaultSelectedID?: number;
	onSelectedItem?: (node: Node | null, isClick: boolean) => void;
	onDoubleClick?: (node: Node | null) => void;
	onCreateItem?: (node: Node) => void;
	onDeleteItem?: (node: Node) => void;
	onPasteItem?: (copied: Node, originalCopy: Node) => void;
	onListUpdated?: () => void;
	onAccept?: (node: Node, isNew: boolean) => void;
	forcedCurrentSelectedItemID?: number | null;
	setForcedCurrentSelectedItemID?: (forced: number | null) => void;
	forcedCurrentSelectedItemIndex?: number | null;
	setForcedCurrentSelectedItemIndex?: (forced: number | null) => void;
	minWidth?: number;
	width?: number;
	minHeight?: number;
	height?: number;
	byIndex?: boolean;
	onDrop?: () => Promise<void>;
	disabled?: boolean;
	scrollable?: boolean;
	multipleSelection?: boolean;
	applyDefault?: boolean;
	noFirstSelection?: boolean;
	deselectable?: boolean;
	isLocalization?: boolean;
	cannotAddEditRemoveRoot?: boolean;
	hideCheck?: boolean;
	triggerUpdate?: boolean;
	doNotOpenDialog?: boolean;
	forceOpenDialogOnCreate?: boolean;
	inputNameWidth?: INPUT_TYPE_WIDTH;
	hideTooltip?: boolean;
	blurOnMouseLeave?: boolean;
	triggerNewItem?: boolean;
	rowActions?: TreeRowAction[];
	getTooltip?: (node: Node) => string;
	getText?: (node: Node) => ReactNode;
	getSelectionNode?: (node: Node) => Node;
	keepSelectionOnInsert?: boolean;
	onDialogLivePreview?: (node: Node, command: Model.MapObjectCommand | null, isNew: boolean) => void;
	onDialogModelLivePreview?: (model: Model.Base | null, isNew: boolean) => void;
	renderDialog?: (options: DIALOG_OPTIONS) => ReactNode;
};

export const TREES_SMALL_MIN_WIDTH = 75;
export const TREES_MIN_WIDTH = 150;
export const TREES_MIN_HEIGHT = 100;
export const TREES_LARGE_MIN_WIDTH = 250;
export const TREES_LARGE_MIN_HEIGHT = 200;

function Tree({
	list,
	constructorType = Model.Base,
	defaultNewModel,
	cannotAdd = false,
	cannotEdit = false,
	cannotDragDrop = false,
	cannotUpdateListSize = false,
	cannotDelete = false,
	canDelete,
	canEditName,
	canBeEmpty = false,
	canForcePasteAdd = false,
	canDisable = false,
	cannotClear = false,
	doNotGenerateIDOnPaste = false,
	doNotShowID = false,
	showEditName = false,
	multipleLevels = false,
	showLineNumbers = false,
	contextMenuItems,
	defaultSelectedID,
	onSelectedItem,
	onDoubleClick,
	onCreateItem,
	onDeleteItem,
	onPasteItem,
	onListUpdated,
	onAccept,
	forcedCurrentSelectedItemID,
	setForcedCurrentSelectedItemID,
	forcedCurrentSelectedItemIndex,
	setForcedCurrentSelectedItemIndex,
	byIndex = false,
	onDrop,
	minWidth,
	width,
	minHeight,
	height,
	disabled = false,
	scrollable = false,
	multipleSelection = false,
	applyDefault = false,
	noFirstSelection = false,
	deselectable = false,
	isLocalization = false,
	cannotAddEditRemoveRoot = false,
	hideCheck = false,
	doNotOpenDialog = false,
	forceOpenDialogOnCreate = false,
	inputNameWidth = INPUT_TYPE_WIDTH.SMALL,
	hideTooltip = false,
	blurOnMouseLeave = false,
	triggerNewItem,
	rowActions,
	getTooltip,
	getText,
	getSelectionNode,
	keepSelectionOnInsert = false,
	onDialogLivePreview,
	onDialogModelLivePreview,
	renderDialog,
}: Props) {
	const { t } = useTranslation();

	const listRef = useRef<HTMLDivElement>(null);
	const doubleTapHandler = useRef(Utils.createDoubleTapHandler()).current;
	const handleSetFocusRef = useRef<(b: boolean) => void>(() => {});
	const treeId = useRef(Math.random());
	const isFirstTriggerNewItem = useRef(true);

	const createDefault = (id: number) => {
		if (applyDefault) {
			const model = new constructorType();
			model.applyDefault();
			model.id = id;
			model.name = '';
			return model;
		} else {
			return Model.Base.create(id, '');
		}
	};

	const defaultID =
		defaultSelectedID === undefined ? (list && list.length && list[0].content.id) || -1 : defaultSelectedID;
	const defaultNotExpandedItemsList = useMemo(() => Node.getNotExpandedItemsList(list), [list]);

	const [currentSelectedItemNode, setCurrentSelectedItemNode] = useState(() =>
		deselectable
			? null
			: ((byIndex ? list[0] : Node.getNodeByID(list, defaultID)) ??
				(cannotAdd ? null : Node.create(createDefault(-1)))),
	);
	const [additionalSelectedNodes, setAdditionalSelectedNodes] = useState<Node[]>([]);
	const [notExpandedItemsList, setNotExpandedItemsList] = useState<number[]>(defaultNotExpandedItemsList);
	const [, setForceUpdate] = useState(false);
	const [isOpenDialog, setIsOpenDialog] = useState(false);
	const [nameInputKey, setNameInputKey] = useState(0);
	const [newModel, setNewModel] = useState<Model.Base | null>(null);
	const [draggedNode, setDraggedNode] = useState<Node | null>(null);
	const pendingSingleSelectNode = useRef<Node | null>(null);
	const [currentName, setCurrentName] = useStateString();
	const [needScroll, setNeedScroll] = useState(false);
	const [isFocused, setIsFocused] = useState(false);
	const [isDialogUpdateListSizeOpen, setIsDialogUpdateListSizeOpen] = useState(false);
	const [isDialogUpdateIDOpen, setIsDialogUpdateIDOpen] = useState(false);

	const copiedItems = useSelector((state: RootState) => state.projects.copiedItems);
	const insertAboveSelection = useSelector((state: RootState) => state.settings.insertAboveSelection);

	const selectedElementRef = useRef<HTMLDivElement>(null);

	const dispatch = useDispatch();

	let hasCustomItems = true;
	if (!contextMenuItems) {
		contextMenuItems = [
			CONTEXT_MENU_ITEM_KIND.EDIT,
			CONTEXT_MENU_ITEM_KIND.NEW,
			CONTEXT_MENU_ITEM_KIND.COPY,
			CONTEXT_MENU_ITEM_KIND.CUT,
			CONTEXT_MENU_ITEM_KIND.PASTE,
			CONTEXT_MENU_ITEM_KIND.PASTE_OVER,
			CONTEXT_MENU_ITEM_KIND.DELETE,
			CONTEXT_MENU_ITEM_KIND.CLEAR,
		];
		if (!cannotUpdateListSize && !cannotAdd) {
			ArrayUtils.insertAt(contextMenuItems, 2, CONTEXT_MENU_ITEM_KIND.UPDATE_LIST_SIZE);
			ArrayUtils.insertAt(contextMenuItems, 2, CONTEXT_MENU_ITEM_KIND.UPDATE_ID);
		}
		if (canDisable) {
			contextMenuItems.push(CONTEXT_MENU_ITEM_KIND.DISABLE);
		}
		hasCustomItems = false;
	}

	const isEditNameDisabled = () =>
		disabled ||
		!currentSelectedItemNode ||
		currentSelectedItemNode.content.id <= 0 ||
		(canEditName !== undefined && !canEditName(currentSelectedItemNode));

	const canPaste = () => copiedItems?.constructorClass === constructorType && !cannotEdit;

	const getNodeID = () => currentSelectedItemNode?.content?.id ?? null;

	const getNewIndex = () => {
		if (currentSelectedItemNode) {
			const currentList = currentSelectedItemNode.parent?.children ?? list;
			let index = currentList.indexOf(currentSelectedItemNode);
			if (index === -1) {
				index = currentList.length;
			}
			return index;
		}
		return 0;
	};

	const getInsertIndex = () => {
		let index = getNewIndex();
		if (!currentSelectedItemNode) {
			return index;
		}
		if (!insertAboveSelection) {
			return index + Math.max(1, currentSelectedItemNode.content.getSelectionNextIndexes());
		}
		const currentList = currentSelectedItemNode.parent?.children ?? list;
		while (index > 0 && index < currentList.length && currentList[index].content.isFixedNode()) {
			index--;
		}
		return index;
	};

	const isKeepingSelectionOnInsert = () => keepSelectionOnInsert && insertAboveSelection;

	const isEmpty = byIndex ? getNewIndex() === list.length : (getNodeID() ?? -1) <= 0;

	const isSelected = (id: number) => id === (byIndex ? getNewIndex() : getNodeID());

	const isSelectedEmptyNode = (emptyNode: Node) =>
		currentSelectedItemNode !== null &&
		currentSelectedItemNode.content.id < 0 &&
		currentSelectedItemNode.parent === emptyNode.parent &&
		!(currentSelectedItemNode.parent?.children ?? list).includes(currentSelectedItemNode);

	const scrollToSelectedElement = () => {
		if (listRef.current && selectedElementRef.current) {
			const containerRect = listRef.current.getBoundingClientRect();
			const itemRect = selectedElementRef.current.getBoundingClientRect();
			const targetScrollTop =
				listRef.current.scrollTop +
				(itemRect.top - containerRect.top) -
				containerRect.height / 2 +
				itemRect.height / 2;
			listRef.current.scrollTo({
				top: targetScrollTop,
				behavior: 'smooth',
			});
		}
	};

	const handleSwitchExpandedItem = (id: number, expanded: boolean) => {
		const newList = [...notExpandedItemsList];
		if (expanded) {
			ArrayUtils.removeElement(newList, id);
		} else {
			newList.push(id);
		}
		setNotExpandedItemsList(newList);
	};

	const getAllNodes = (nodes: Node[]): Node[] => nodes.flatMap((node) => [node, ...getAllNodes(node.children)]);

	const handleMouseDownItem = (selectedNode: Node, event: React.MouseEvent) => {
		if (disabled) {
			return;
		}
		const node = getSelectionNode?.(selectedNode) ?? selectedNode;
		if (currentSelectedItemNode === node) {
			if (multipleSelection && additionalSelectedNodes.length > 0) {
				pendingSingleSelectNode.current = node;
			}
			return;
		}
		if (multipleSelection && event.ctrlKey && event.shiftKey && currentSelectedItemNode) {
			const nodes = getAllNodes(list);
			const start = nodes.indexOf(currentSelectedItemNode);
			const end = nodes.indexOf(node);
			if (start !== -1 && end !== -1) {
				setAdditionalSelectedNodes(
					nodes
						.slice(Math.min(start, end), Math.max(start, end) + 1)
						.filter((selectedNode) => selectedNode !== currentSelectedItemNode),
				);
			}
		} else if (
			multipleSelection &&
			(event.shiftKey || event.ctrlKey || Inputs.isSHIFT || Inputs.isCTRL) &&
			currentSelectedItemNode
		) {
			if (node.content.id !== currentSelectedItemNode.content.id) {
				if (additionalSelectedNodes.some((n) => n.content.id === node.content.id)) {
					setAdditionalSelectedNodes(additionalSelectedNodes.filter((n) => node.content.id !== n.content.id));
				} else {
					setAdditionalSelectedNodes([...additionalSelectedNodes, node]);
				}
			} else {
				if (additionalSelectedNodes.length > 0) {
					setCurrentSelectedItemNode(additionalSelectedNodes[0]);
					setAdditionalSelectedNodes(additionalSelectedNodes.slice(1));
				}
			}
		} else if (multipleSelection && additionalSelectedNodes.some((n) => n.content.id === node.content.id)) {
			pendingSingleSelectNode.current = node;
		} else {
			setCurrentSelectedItemNode(node);
			setAdditionalSelectedNodes([]);
		}
		setCurrentName(node.content.name);
		if (onSelectedItem) {
			onSelectedItem(node, true);
		}
	};

	const handleDoubleClick = async () => {
		if (disabled) {
			return;
		}
		if (!hasCustomItems && (!cannotAddEditRemoveRoot || currentSelectedItemNode !== list[0])) {
			if (isEmpty && !cannotAdd) {
				await handleNewItem();
			} else if (!isEmpty && !cannotEdit) {
				await handleEditItem();
			}
		}
		RPM.treeCurrentItems = list;
		RPM.treeCurrentItem = currentSelectedItemNode;
		RPM.treeCurrentForceUpdate = () => {
			setForceUpdate((value) => !value);
		};
		RPM.treeCurrentSetSelectedItem = (node: Node) => {
			setCurrentSelectedItemNode(node);
			onSelectedItem?.(node, false);
		};
		onDoubleClick?.(currentSelectedItemNode);
	};

	const handleNewItem = async () => {
		let model: Model.Base;
		if (defaultNewModel) {
			model = defaultNewModel.clone();
		} else {
			model = new constructorType();
			model.applyDefault();
		}
		model.id = Node.getNewID(list);
		setNewModel(model);
		if (
			!forceOpenDialogOnCreate &&
			(doNotOpenDialog || constructorType === Model.Base || constructorType === Model.Localization)
		) {
			handleAcceptDialog(model);
		} else {
			setIsOpenDialog(true);
		}
	};

	const handleEditItem = async () => {
		setIsOpenDialog(true);
	};

	const handleUpdateListSize = async () => {
		setIsDialogUpdateListSizeOpen(true);
	};

	const handleAcceptUpdateListSize = (newSize: number) => {
		let node: Node | null = null;
		if (newSize < list.length) {
			while (list.length > newSize) {
				node = list[list.length - 1];
				ArrayUtils.removeElement(list, node);
				onDeleteItem?.(node);
			}
		} else {
			while (list.length < newSize) {
				const model = new constructorType();
				model.applyDefault();
				model.id = Node.getNewID(list);
				node = Node.create(model);
				list.push(node);
				onCreateItem?.(node);
				onAccept?.(node, true);
			}
		}
		if (node) {
			setCurrentSelectedItemNode(node);
			onSelectedItem?.(node, false);
			onListUpdated?.();
		}
	};

	const getCorrectSelectedNodes = () => {
		const selectedNodes = [currentSelectedItemNode!, ...additionalSelectedNodes];
		const selectedNodesComplete: Node[] = [];
		for (const node of selectedNodes) {
			const isFixed = node.content.isFixedNode();
			if (!isFixed) {
				selectedNodesComplete.push(node);
				const currentList = node.parent?.children ?? list;
				const selectionIndexes = node.content.getSelectionNextIndexes();
				const index = currentList.indexOf(node) + 1;
				for (let i = 0; i < selectionIndexes - 1; i++) {
					selectedNodesComplete.push(currentList[index + i]);
				}
			}
		}
		const selectedWithoutChildren: Node[] = [];
		for (const node of selectedNodesComplete) {
			if (node && !node.getParents().some((parent) => selectedNodesComplete.includes(parent))) {
				selectedWithoutChildren.push(node);
			}
		}
		const reorderedNodes: Node[] = [];
		reorderSelectedNodes(reorderedNodes, list, selectedWithoutChildren);
		return reorderedNodes;
	};

	const reorderSelectedNodes = (result: Node[], nodes: Node[], selectedNodes: Node[]) => {
		for (const node of nodes) {
			if (selectedNodes.includes(node) && !result.includes(node)) {
				result.push(node);
			}
			reorderSelectedNodes(result, node.children, selectedNodes);
		}
	};

	const handleCopyItem = async () => {
		const nodes = getCorrectSelectedNodes();
		if (nodes.length > 0) {
			dispatch(setCopiedItems(await Node.saveToCopy(nodes)));
		}
	};

	const handleCutItem = async () => {
		const nodes = getCorrectSelectedNodes();
		if (nodes.length > 0) {
			const copied = await Node.saveToCopy(nodes);
			copied.isCut = true;
			copied.sourceNodes = nodes;
			dispatch(setCopiedItems(copied));
		}
	};

	const pasteCutItem = () => {
		if (copiedItems!.isCut && copiedItems!.sourceNodes) {
			for (const sourceNode of copiedItems!.sourceNodes) {
				ArrayUtils.removeElement(sourceNode.parent?.children ?? list, sourceNode);
				onDeleteItem?.(sourceNode);
			}
			dispatch(setCopiedItems(null));
		}
	};

	const handlePasteItem = async () => {
		if (currentSelectedItemNode && copiedItems) {
			const nodes = copiedItems.values;
			const currentList = currentSelectedItemNode.parent?.children ?? list;
			let index = getNewIndex();
			let cloned: Node;
			let firstCloned: Node | null = null;
			if (cannotAdd && !canForcePasteAdd) {
				const id = currentList[index].content.id;
				currentList[index].content.copy(nodes[0].content);
				currentList[index].content.id = id;
				setCurrentName(currentList[index].content.name);
			} else {
				index = getInsertIndex();
				for (const node of nodes) {
					cloned = node.clone();
					if (firstCloned === null) {
						firstCloned = cloned;
					}
					cloned.parent = currentSelectedItemNode.parent;
					ArrayUtils.insertAt(currentList, index++, cloned);
					if (!doNotGenerateIDOnPaste) {
						generateNewIDsToAllNodes(cloned);
					}
					onPasteItem?.(cloned, node);
				}
				if (firstCloned && !isKeepingSelectionOnInsert()) {
					setCurrentSelectedItemNode(firstCloned);
					onSelectedItem?.(firstCloned, false);
					setCurrentName(firstCloned.content.name);
				}
			}
			pasteCutItem();
			setForceUpdate((value) => !value);
			onListUpdated?.();
		}
	};

	const handlePasteOverStructure = () => {
		const nodes = copiedItems!.values;
		const selectedNode = currentSelectedItemNode!;
		const currentList = selectedNode.parent?.children ?? list;
		let index = currentList.indexOf(selectedNode);
		for (const node of getCompleteNodes(selectedNode)) {
			ArrayUtils.removeElement(currentList, node);
			onDeleteItem?.(node);
		}
		let firstCloned: Node | null = null;
		for (const node of nodes) {
			const cloned = node.clone();
			cloned.parent = selectedNode.parent;
			ArrayUtils.insertAt(currentList, index++, cloned);
			if (!doNotGenerateIDOnPaste) {
				generateNewIDsToAllNodes(cloned);
			}
			onPasteItem?.(cloned, node);
			firstCloned ??= cloned;
		}
		pasteCutItem();
		setCurrentSelectedItemNode(firstCloned);
		setCurrentName(firstCloned?.content.name ?? '');
		setForceUpdate((value) => !value);
		onListUpdated?.();
		onSelectedItem?.(firstCloned, false);
	};

	const handlePasteOverItem = async () => {
		if (currentSelectedItemNode && copiedItems) {
			if (currentSelectedItemNode.content instanceof MapObjectCommand) {
				handlePasteOverStructure();
				return;
			}
			const nodes = copiedItems.values;
			const currentList = currentSelectedItemNode.parent?.children ?? list;
			const index = getNewIndex();
			const id = currentList[index].content.id;
			const cloned = nodes[0].content.clone();
			cloned.id = id;
			currentList[index].content = cloned;
			setCurrentName(currentList[index].content.name);
			onPasteItem?.(currentList[index], nodes[0]);
			pasteCutItem();
			setForceUpdate((value) => !value);
			onListUpdated?.();
			onSelectedItem?.(currentList[index], false);
		}
	};

	const handleUpdateID = async () => {
		setIsDialogUpdateIDOpen(true);
	};

	const handleAcceptUpdateID = (newID: number) => {
		if (currentSelectedItemNode) {
			const oldID = currentSelectedItemNode.content.id;
			if (newID !== oldID) {
				const existingNode = Node.getNodeByID(list, newID);
				if (existingNode) {
					existingNode.content.id = oldID;
				}
				currentSelectedItemNode.content.id = newID;
				onListUpdated?.();
			}
		}
	};

	const generateNewIDsToAllNodes = (node: Node) => {
		const usedIDs = new Set<number>();
		const collectUsedIDs = (nodes: Node[]) => {
			for (const currentNode of nodes) {
				if (currentNode === node) {
					continue;
				}
				usedIDs.add(currentNode.content.id);
				collectUsedIDs(currentNode.children);
			}
		};
		const updateIDs = (currentNode: Node) => {
			let id = 1;
			while (usedIDs.has(id)) {
				id++;
			}
			currentNode.content.id = id;
			usedIDs.add(id);
			for (const child of currentNode.children) {
				updateIDs(child);
			}
		};
		collectUsedIDs(list);
		updateIDs(node);
	};

	const handleClearItem = async () => {
		if (currentSelectedItemNode && !isEmpty) {
			currentSelectedItemNode.content = currentSelectedItemNode.content.clone();
			const model = currentSelectedItemNode.content;
			const id = model.id;
			model.applyDefault();
			model.id = id;
			model.name = '';
			setCurrentName('');
			onSelectedItem?.(currentSelectedItemNode, false);
			onListUpdated?.();
		}
	};

	const handleDisableItem = async () => {
		if (currentSelectedItemNode && !isEmpty) {
			(currentSelectedItemNode.content as MapObjectCommand).disabled = !(
				currentSelectedItemNode.content as MapObjectCommand
			).disabled;
			setForceUpdate((value) => !value);
			onListUpdated?.();
		}
	};

	const handleDeleteItem = async () => {
		const nodes = getCorrectSelectedNodes();
		if (nodes.length > 0) {
			for (const node of nodes) {
				node.willBeDeleted = true;
			}
			getTreeItems(list, []);
			const nextNode = nodes[nodes.length - 1].next ?? nodes[0].previous ?? null;
			for (const node of nodes) {
				ArrayUtils.removeElement(node.parent?.children ?? list, node);
				onDeleteItem?.(node);
			}
			setCurrentSelectedItemNode(nextNode);
			onListUpdated?.();
			onSelectedItem?.(nextNode, false);
		}
	};

	const handleAcceptDialog = (model?: Model.Base | null) => {
		if (model === undefined) {
			model = newModel;
		}
		let node: Node | null = null;
		if (model && currentSelectedItemNode) {
			const currentList = currentSelectedItemNode.parent?.children ?? list;
			const newNode = Node.create(model);
			newNode.parent = currentSelectedItemNode.parent;
			ArrayUtils.insertAt(currentList, getInsertIndex(), newNode);
			onCreateItem?.(newNode);
			onAccept?.(newNode, true);
			node = isKeepingSelectionOnInsert() ? currentSelectedItemNode : newNode;
		} else {
			node = currentSelectedItemNode;
			onAccept?.(node!, false);
		}
		setNewModel(null);
		setCurrentSelectedItemNode(node);
		setCurrentName(node?.content.name ?? '');
		setNameInputKey((value) => value + 1);
		onSelectedItem?.(node, false);
		onListUpdated?.();
		handleSetFocus(true);
	};

	const handleRejectDialog = () => {
		setNewModel(null);
		handleSetFocus(true);
	};

	const removeDragDropClasses = (target: HTMLElement) => {
		target.classList.remove('dragOverTop');
		target.classList.remove('dragOverBot');
		target.classList.remove('dragOverComplete');
	};

	const getCompleteNodes = (node: Node): Node[] => {
		const nodes = [];
		nodes.push(node);
		const currentList = node.parent?.children ?? list;
		const selectionIndexes = node.content.getSelectionNextIndexes();
		const index = currentList.indexOf(node) + 1;
		for (let i = 0; i < selectionIndexes - 1; i++) {
			nodes.push(currentList[index + i]);
		}
		return nodes;
	};

	const checkNodeInsideNode = (node1: Node, node2: Node): boolean => {
		return checkNodeInside(node2, getCompleteNodes(node1));
	};

	const checkNodeInside = (otherNode: Node, nodes: Node[]): boolean => {
		const parent = otherNode.parent;
		if (parent !== null) {
			if (nodes.includes(parent)) {
				return true;
			}
			return checkNodeInside(parent, nodes);
		}
		return false;
	};

	const handleDragStart = (event: React.DragEvent, node: Node) => {
		pendingSingleSelectNode.current = null;
		const row = event.currentTarget as HTMLElement;
		const dragImage = row.cloneNode(true) as HTMLElement;
		const rowRect = row.getBoundingClientRect();
		const rowStyle = window.getComputedStyle(row);
		dragImage.style.position = 'fixed';
		dragImage.style.left = `${rowRect.left}px`;
		dragImage.style.top = `${rowRect.top}px`;
		dragImage.style.zIndex = '2147483647';
		dragImage.style.pointerEvents = 'none';
		dragImage.style.width = `${rowRect.width}px`;
		dragImage.style.backgroundColor = rowStyle.backgroundColor;
		dragImage.style.color = rowStyle.color;
		document.body.appendChild(dragImage);
		event.dataTransfer.setDragImage(dragImage, 12, 10);
		window.setTimeout(() => dragImage.remove(), 0);
		setDraggedNode(node);
	};

	const handleDragEnd = () => {
		setDraggedNode(null);
		listRef.current
			?.querySelectorAll<HTMLElement>('.dragOverTop, .dragOverBot, .dragOverComplete')
			.forEach(removeDragDropClasses);
	};

	const isMultiDrag = () =>
		additionalSelectedNodes.length > 0 &&
		(draggedNode === currentSelectedItemNode || additionalSelectedNodes.some((n) => n === draggedNode));

	const getDraggedNodes = (): Node[] => {
		if (!draggedNode) return [];
		return isMultiDrag() ? getCorrectSelectedNodes() : getCompleteNodes(draggedNode);
	};

	const canDropOnNode = (node: Node) => {
		const draggedNodes = getDraggedNodes();
		const isDraggedNode = byIndex
			? draggedNodes.includes(node)
			: draggedNodes.some((n) => n.content.id === node.content.id);
		const isInsideAny = draggedNodes.some((n) => checkNodeInsideNode(n, node));
		const isChildOfAny = draggedNodes.some((n) => Node.checkIDExists(n.children, node.content.id));
		return !isDraggedNode && !isInsideAny && !isChildOfAny;
	};

	const getDropPosition = (
		event: React.DragEvent,
		node: Node,
		onlyTop: boolean,
	): 'dragOverTop' | 'dragOverBot' | 'dragOverComplete' => {
		if (onlyTop) {
			return 'dragOverTop';
		}
		const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0;
		if (node.isFolder()) {
			if (ratio < 0.25) {
				return 'dragOverTop';
			}
			return ratio > 0.75 ? 'dragOverBot' : 'dragOverComplete';
		}
		return ratio < 0.5 ? 'dragOverTop' : 'dragOverBot';
	};

	const handleDragOver = async (event: React.DragEvent, node: Node, onlyTop = false) => {
		event.preventDefault();
		const target = event.currentTarget as HTMLElement;
		if (draggedNode) {
			removeDragDropClasses(target);
			if (canDropOnNode(node)) {
				event.dataTransfer.dropEffect = 'move';
				target.classList.add(getDropPosition(event, node, onlyTop));
			} else {
				event.dataTransfer.dropEffect = 'none';
			}
		} else {
			event.dataTransfer.dropEffect = 'none';
			target.style.cursor = 'not-allowed';
		}
	};

	const handleDragLeave = (event: React.DragEvent) => {
		const target = event.currentTarget as HTMLElement;
		const related = event.relatedTarget;
		if (related instanceof globalThis.Node && target.contains(related)) {
			return;
		}
		removeDragDropClasses(target);
	};

	const handleDrop = async (event: React.DragEvent, node: Node, onlyTop = false) => {
		event.preventDefault();
		const target = event.currentTarget as HTMLElement;
		removeDragDropClasses(target);
		if (draggedNode) {
			if (canDropOnNode(node)) {
				const position = getDropPosition(event, node, onlyTop);
				const nodesToMove = getDraggedNodes();
				for (const n of nodesToMove) {
					ArrayUtils.removeElement(n.parent?.children ?? list, n);
				}
				if (position === 'dragOverComplete') {
					for (const n of nodesToMove) {
						node.children.push(n);
						n.parent = node;
					}
				} else {
					const dropList = node.parent?.children ?? list;
					let index = dropList.indexOf(node);
					if (index === -1) {
						index = dropList.length;
					} else if (position === 'dragOverBot') {
						index++;
					}
					for (const n of nodesToMove) {
						ArrayUtils.insertAt(dropList, index++, n);
						n.parent = node.parent;
					}
				}
			}
			setDraggedNode(null);
			await onDrop?.();
			onListUpdated?.();
		}
	};

	const handleChangeName = (name: string) => {
		if (currentSelectedItemNode && !isEditNameDisabled()) {
			currentSelectedItemNode.content.name = name;
			setCurrentName(name);
			onListUpdated?.();
		}
	};

	const handleSetFocus = (b: boolean) => {
		if (b && disabled) {
			return;
		}
		if (b) {
			window.dispatchEvent(new CustomEvent('tree-focus-claimed', { detail: { id: treeId.current } }));
		}
		RPM.isFocusingTree = b;
		setIsFocused(b);
	};
	handleSetFocusRef.current = handleSetFocus;

	const isOpenDialogRef = useRef(isOpenDialog);
	isOpenDialogRef.current = isOpenDialog;
	const onSelectedItemRef = useRef(onSelectedItem);
	onSelectedItemRef.current = onSelectedItem;

	const handleContentMouseUp = () => {
		if (pendingSingleSelectNode.current) {
			setCurrentSelectedItemNode(pendingSingleSelectNode.current);
			setAdditionalSelectedNodes([]);
			pendingSingleSelectNode.current = null;
		}
	};

	const handleContentMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
		const rect = listRef.current?.getBoundingClientRect();
		if (
			rect &&
			e.clientX >= rect.left &&
			e.clientX <= rect.right &&
			e.clientY >= rect.top &&
			e.clientY <= rect.bottom
		) {
			return;
		}
		handleSetFocusRef.current(false);
	};

	useEffect(() => {
		if (!blurOnMouseLeave) return;
		const el = listRef.current;
		if (!el) return;
		const handleMouseDown = () => handleSetFocusRef.current(true);
		el.addEventListener('mousedown', handleMouseDown);
		return () => el.removeEventListener('mousedown', handleMouseDown);
	}, [blurOnMouseLeave]);

	useEffect(() => {
		const handleFocusClaimed = (e: Event) => {
			const event = e as CustomEvent<{ id: number }>;
			if (event.detail.id !== treeId.current) {
				handleSetFocusRef.current(false);
			}
		};
		window.addEventListener('tree-focus-claimed', handleFocusClaimed);
		return () => window.removeEventListener('tree-focus-claimed', handleFocusClaimed);
	}, []);

	useEffect(() => {
		if (!blurOnMouseLeave || !isFocused) return;
		const handleDocumentMouseMove = (e: MouseEvent) => {
			const rect = listRef.current?.getBoundingClientRect();
			if (!rect) return;
			if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
				handleSetFocusRef.current(false);
			}
		};
		document.addEventListener('mousemove', handleDocumentMouseMove);
		return () => document.removeEventListener('mousemove', handleDocumentMouseMove);
	}, [blurOnMouseLeave, isFocused]);

	useLayoutEffect(() => {
		if (
			forcedCurrentSelectedItemID !== undefined &&
			forcedCurrentSelectedItemID !== null &&
			setForcedCurrentSelectedItemID
		) {
			const node = Node.getNodeByID(list, forcedCurrentSelectedItemID);
			setCurrentSelectedItemNode(node);
			setCurrentName(node?.content?.name || '');
			setForcedCurrentSelectedItemID(null);
			if (node) {
				setNeedScroll(true);
			}
			if (onSelectedItem) {
				onSelectedItem(node, false);
			}
		}
	}, [forcedCurrentSelectedItemID, setForcedCurrentSelectedItemID]);

	useLayoutEffect(() => {
		if (
			forcedCurrentSelectedItemIndex !== undefined &&
			forcedCurrentSelectedItemIndex !== null &&
			setForcedCurrentSelectedItemIndex
		) {
			const node =
				forcedCurrentSelectedItemIndex === -1
					? null
					: (list[forcedCurrentSelectedItemIndex] ?? Node.create(createDefault(-1)));
			setCurrentSelectedItemNode(node);
			setCurrentName(node?.content?.name ?? '');
			setForcedCurrentSelectedItemIndex(null);
			if (node) {
				setNeedScroll(true);
			}
			if (onSelectedItem) {
				onSelectedItem(node, false);
			}
		}
	}, [forcedCurrentSelectedItemIndex, setForcedCurrentSelectedItemIndex]);

	useLayoutEffect(() => {
		if (!noFirstSelection && !deselectable) {
			const node =
				(defaultSelectedID === undefined ? list[0] : Node.getNodeByID(list, defaultSelectedID)) ??
				Node.create(createDefault(-1));
			setCurrentSelectedItemNode(node);
			setCurrentName(node.content.name);
			if (onSelectedItem) {
				onSelectedItem(node, false);
			}
		}
	}, [list]);

	useEffect(() => {
		if (needScroll) {
			scrollToSelectedElement();
			setNeedScroll(false);
		}
	}, [needScroll, currentSelectedItemNode]);

	useEffect(() => {
		if (triggerNewItem === undefined) {
			return;
		}
		if (isFirstTriggerNewItem.current) {
			isFirstTriggerNewItem.current = false;
			return;
		}
		handleNewItem().catch(console.error);
	}, [triggerNewItem]);

	useEffect(() => {
		if (currentSelectedItemNode) {
			setCurrentSelectedItemNode(currentSelectedItemNode);
			setCurrentName(currentSelectedItemNode.content.name);
			if (currentSelectedItemNode) {
				scrollToSelectedElement();
			}
			if (onSelectedItem) {
				onSelectedItem(currentSelectedItemNode, false);
			}
		}

		const handleMouseDownOutside = (e: MouseEvent) => {
			if (listRef.current && !listRef.current.contains(e.target as globalThis.Node)) {
				handleSetFocus(false);
				const isCanvasCameraControl =
					e.target instanceof HTMLCanvasElement && (e.button !== 0 || e.shiftKey);
				if (deselectable && !isOpenDialogRef.current && !isCanvasCameraControl) {
					setCurrentSelectedItemNode(null);
					setAdditionalSelectedNodes([]);
					onSelectedItemRef.current?.(null, true);
				}
			}
		};
		const dialog = Utils.getViewport();
		dialog.addEventListener('mousedown', handleMouseDownOutside as EventListener);
		return () => {
			dialog.removeEventListener('mousedown', handleMouseDownOutside as EventListener);
		};
	}, []);

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (isFocused && Utils.isInTopViewport(listRef.current)) {
				if (multipleSelection && !disabled && event.ctrlKey && event.key.toUpperCase() === 'A') {
					event.preventDefault();
					const nodes = getAllNodes(list).filter((node) => node.content.id > 0);
					if (nodes.length > 0) {
						setCurrentSelectedItemNode(nodes[0]);
						setAdditionalSelectedNodes(nodes.slice(1));
						setCurrentName(nodes[0].content.name);
						onSelectedItem?.(nodes[0], true);
					}
					return;
				}
				const currentTime = new Date().getTime();
				switch (event.key.toUpperCase()) {
					case 'ARROWUP':
						if (currentSelectedItemNode?.previous) {
							event.preventDefault();
							setCurrentSelectedItemNode(currentSelectedItemNode.previous);
							if (currentTime >= RPM.treeArrowTime + RPM.TREE_ARROW_LIMIT) {
								RPM.treeArrowTime = currentTime;
								onSelectedItem?.(currentSelectedItemNode.previous, true);
							}
							setNeedScroll(true);
						}
						break;
					case 'ARROWDOWN':
						if (currentSelectedItemNode?.next) {
							event.preventDefault();
							setCurrentSelectedItemNode(currentSelectedItemNode.next);
							if (currentTime >= RPM.treeArrowTime + RPM.TREE_ARROW_LIMIT) {
								RPM.treeArrowTime = currentTime;
								onSelectedItem?.(currentSelectedItemNode.next, true);
							}
							setNeedScroll(true);
						}
						break;
					default:
						break;
				}
			}
			return true;
		};
		const handleKeyUp = (event: KeyboardEvent) => {
			if (isFocused && Utils.isInTopViewport(listRef.current)) {
				switch (event.key.toUpperCase()) {
					case 'ARROWUP':
					case 'ARROWDOWN':
						if (currentSelectedItemNode) {
							onSelectedItem?.(currentSelectedItemNode, true);
						}
						break;
					default:
						break;
				}
			}
		};
		window.addEventListener('keydown', handleKeyDown);
		window.addEventListener('keyup', handleKeyUp);
		return () => {
			window.removeEventListener('keydown', handleKeyDown);
			window.removeEventListener('keyup', handleKeyUp);
		};
	}, [list, isFocused, currentSelectedItemNode, setCurrentSelectedItemNode]);

	const headers = constructorType.getTreeHeader();
	const lineNumbers = new Map<Node, number>();

	const updateLineNumbers = (nodes: Node[], line = 0): number => {
		for (const node of nodes) {
			lineNumbers.set(node, ++line);
			line = updateLineNumbers(node.children, line);
		}
		return line;
	};

	const getTreeItems = (
		nodes: Node[],
		items: ReactNode[],
		parent: Node | null = null,
		level = 0,
		addEmpty = false,
		emptyID = -1,
		parentSelected = false,
	): { emptyID: number; firstNavNode: Node | null; lastNavNode: Node | null } => {
		const canAddEmptyNode =
			!cannotAdd && ((multipleLevels && addEmpty) || (level === 0 && !cannotAddEditRemoveRoot));
		const canDropAtEnd =
			cannotAdd && !cannotDragDrop && ((multipleLevels && addEmpty) || (level === 0 && !cannotAddEditRemoveRoot));
		let emptyNode: Node | null = null;
		if (canAddEmptyNode || canDropAtEnd) {
			emptyNode = Node.create(createDefault(emptyID));
			emptyNode.parent = parent;
			emptyID--;
		}
		let firstNavNode: Node | null = null;
		let lastNavNode: Node | null = null;
		let selectNextIndexes = 0;
		for (const [index, node] of nodes.entries()) {
			if (firstNavNode === null) firstNavNode = node;
			const nbSelectionNextIndex = node.content.getSelectionNextIndexes();
			const nextNode = nodes[index + 1] ?? (canAddEmptyNode ? emptyNode : null);
			node.next = nextNode;
			if (nextNode && !nextNode.previous) {
				nextNode.previous = node;
			}
			const selected =
				selectNextIndexes > 0 ||
				parentSelected ||
				isSelected(byIndex ? index : node.content.id) ||
				additionalSelectedNodes.includes(node);
			if (selected && selectNextIndexes === 0) {
				selectNextIndexes = nbSelectionNextIndex;
			}
			if (selectNextIndexes > 0) {
				selectNextIndexes--;
			}
			items.push(
				<div key={byIndex ? `${index}-${level}` : node.content.id} ref={selected ? selectedElementRef : null}>
					<TreeItem
						node={node}
						level={level}
						selected={selected}
						onSwitchExpanded={handleSwitchExpandedItem}
						onMouseDown={handleMouseDownItem}
						onDragStart={
							!disabled && node.draggable && !node.content.isFixedNode() ? handleDragStart : undefined
						}
						onDragEnd={handleDragEnd}
						onDragOver={
							!disabled && node.draggable && !node.content.isFixedNode()
								? (e, n) => handleDragOver(e, n, byIndex || nbSelectionNextIndex > 0)
								: undefined
						}
						onDragLeave={
							!disabled && node.draggable && !node.content.isFixedNode() ? handleDragLeave : undefined
						}
						onDrop={
							!disabled && node.draggable && !node.content.isFixedNode()
								? (e, n) => handleDrop(e, n, byIndex || nbSelectionNextIndex > 0)
								: undefined
						}
						draggable={!cannotDragDrop && node.draggable && !node.content.isFixedNode()}
						headers={headers}
						doNotShowID={doNotShowID}
						hideCheck={hideCheck}
						isCutSource={copiedItems?.isCut === true && copiedItems.sourceNodes?.includes(node) === true}
						hideTooltip={hideTooltip}
						tooltip={getTooltip?.(node)}
						text={getText?.(node)}
						rowActions={disabled ? undefined : rowActions}
						lineNumber={showLineNumbers ? lineNumbers.get(node) : undefined}
					/>
				</div>,
			);
			if (!node.willBeDeleted && !ArrayUtils.contains(notExpandedItemsList, node.content.id)) {
				const childItems: ReactNode[] = [];
				const childResult = getTreeItems(
					node.children,
					childItems,
					node,
					level + 1,
					node.content.canHaveChildren(),
					emptyID,
					multipleLevels && selected,
				);
				emptyID = childResult.emptyID;
				if (childResult.firstNavNode !== null) {
					node.next = childResult.firstNavNode;
					childResult.firstNavNode.previous = node;
					childResult.lastNavNode!.next = nextNode;
					if (nextNode) {
						nextNode.previous = childResult.lastNavNode!;
					}
					lastNavNode = childResult.lastNavNode;
				} else {
					lastNavNode = node;
				}
				if (childItems.length > 0) {
					items.push(
						<div
							key={byIndex ? `children-${index}-${level}` : `children-${node.content.id}`}
							className='treeChildrenGroup'
							style={
								{
									'--tree-indent': `calc(var(--tree-gutter, 0px) + ${5 + level * 15 + 8}px)`,
								} as CSSProperties
							}
						>
							{childItems}
						</div>,
					);
				}
			} else {
				lastNavNode = node;
			}
		}
		if (canAddEmptyNode) {
			const selected =
				parentSelected ||
				(byIndex ? isSelected(nodes.length) : isSelectedEmptyNode(emptyNode!)) ||
				additionalSelectedNodes.some((n) => n.content.id === emptyNode!.content.id);
			items.push(
				<div key={byIndex ? nodes.length : emptyNode!.content.id} ref={selected ? selectedElementRef : null}>
					<TreeItem
						node={emptyNode!}
						level={level}
						selected={selected}
						onSwitchExpanded={handleSwitchExpandedItem}
						onMouseDown={handleMouseDownItem}
						onDragOver={!disabled ? (e, n) => handleDragOver(e, n, true) : undefined}
						onDragLeave={!disabled ? handleDragLeave : undefined}
						onDrop={!disabled ? (e, n) => handleDrop(e, n, true) : undefined}
						hideCheck={hideCheck}
						hideTooltip={hideTooltip}
						lineNumber={showLineNumbers ? null : undefined}
					/>
				</div>,
			);
			if (firstNavNode === null) firstNavNode = emptyNode;
			lastNavNode = emptyNode;
		} else if (canDropAtEnd) {
			items.push(
				<div
					key='drop-target-end'
					className='treeItem treeDropTarget'
					style={{ height: 0 }}
					onDragOver={!disabled ? (e) => handleDragOver(e, emptyNode!, true) : undefined}
					onDragLeave={!disabled ? handleDragLeave : undefined}
					onDrop={!disabled ? (e) => handleDrop(e, emptyNode!, true) : undefined}
				/>,
			);
		}
		return { emptyID, firstNavNode, lastNavNode };
	};

	const resetPreviousLinks = (nodes: Node[]) => {
		for (const node of nodes) {
			node.previous = null;
			resetPreviousLinks(node.children);
		}
	};

	const getItems = () => {
		const items: ReactNode[] = [];
		resetPreviousLinks(list);
		lineNumbers.clear();
		if (showLineNumbers) {
			updateLineNumbers(list);
		}
		getTreeItems(list, items);
		return items;
	};

	const getContextMenuItems = () => {
		if (disabled) {
			return [];
		}
		const isFixed = currentSelectedItemNode?.content?.isFixedNode() ?? false;
		const disableAll =
			cannotAddEditRemoveRoot && (currentSelectedItemNode === list[0] || currentSelectedItemNode === list[1]);
		return contextMenuItems!.map((kind) => {
			switch (kind) {
				case CONTEXT_MENU_ITEM_KIND.EDIT:
					return {
						title: `${t('edit')}...`,
						shortcut: [KEY.ENTER, KEY.SPACE],
						onClick: handleEditItem,
						disabled: disableAll || isEmpty || isFixed || additionalSelectedNodes.length > 0 || cannotEdit,
					};
				case CONTEXT_MENU_ITEM_KIND.NEW:
					return {
						title: `${t(insertAboveSelection ? 'insert' : 'new')}...`,
						shortcut: [KEY.ENTER, KEY.SPACE],
						onClick: handleNewItem,
						disabled: disableAll || cannotAdd || isFixed || additionalSelectedNodes.length > 0,
					};
				case CONTEXT_MENU_ITEM_KIND.UPDATE_LIST_SIZE:
					return {
						title: `${t('update.list.size')}...`,
						onClick: handleUpdateListSize,
						disabled: disableAll || cannotAdd,
					};
				case CONTEXT_MENU_ITEM_KIND.COPY:
					return {
						title: t('copy'),
						shortcut: [SPECIAL_KEY.CTRL, KEY.C],
						onClick: handleCopyItem,
						disabled:
							disableAll || ((isEmpty || isFixed) && additionalSelectedNodes.length === 0) || cannotEdit,
					};
				case CONTEXT_MENU_ITEM_KIND.CUT:
					return {
						title: t('cut.clipboard'),
						shortcut: [SPECIAL_KEY.CTRL, KEY.X],
						onClick: handleCutItem,
						disabled:
							disableAll ||
							((isEmpty || isFixed) && additionalSelectedNodes.length === 0) ||
							cannotEdit ||
							cannotDelete,
					};
				case CONTEXT_MENU_ITEM_KIND.PASTE:
					return {
						title: t('paste'),
						shortcut: [SPECIAL_KEY.CTRL, KEY.V],
						onClick: handlePasteItem,
						disabled: disableAll || !canPaste() || isFixed || additionalSelectedNodes.length > 0,
					};
				case CONTEXT_MENU_ITEM_KIND.PASTE_OVER:
					return {
						title: t('paste.over'),
						shortcut: [SPECIAL_KEY.CTRL, KEY.B],
						onClick: handlePasteOverItem,
						disabled: disableAll || !canPaste() || isEmpty || isFixed || additionalSelectedNodes.length > 0,
					};
				case CONTEXT_MENU_ITEM_KIND.UPDATE_ID:
					return {
						title: `${t('update.id')}...`,
						shortcut: [KEY.I],
						onClick: handleUpdateID,
						disabled:
							disableAll ||
							isEmpty ||
							isFixed ||
							additionalSelectedNodes.length > 0 ||
							cannotEdit ||
							list.length <= 1,
					};
				case CONTEXT_MENU_ITEM_KIND.DELETE:
					return {
						title: t('delete'),
						shortcut: [KEY.DELETE],
						onClick: handleDeleteItem,
						disabled:
							disableAll ||
							(canDelete && !canDelete(currentSelectedItemNode)) ||
							((isEmpty || isFixed) && additionalSelectedNodes.length === 0) ||
							cannotDelete ||
							(!canBeEmpty && list.length === 1),
					};
				case CONTEXT_MENU_ITEM_KIND.CLEAR:
					return {
						title: t('clear'),
						shortcut: [SPECIAL_KEY.CTRL, KEY.D],
						onClick: handleClearItem,
						disabled:
							disableAll ||
							cannotClear ||
							isEmpty ||
							isFixed ||
							additionalSelectedNodes.length > 0 ||
							cannotEdit,
					};
				case CONTEXT_MENU_ITEM_KIND.DISABLE: {
					const isCommandDisabled = (currentSelectedItemNode?.content as MapObjectCommand)?.disabled;
					return {
						title: t(isCommandDisabled ? 'enable' : 'disable'),
						shortcut: [KEY.D],
						onClick: handleDisableItem,
						disabled: disableAll || isEmpty || isFixed || additionalSelectedNodes.length > 0,
					};
				}
				default: {
					const customItem = { ...kind };
					if (kind.onClick) {
						customItem.onClick = async () => {
							RPM.treeCurrentItems = list;
							RPM.treeCurrentItem = currentSelectedItemNode;
							RPM.treeCurrentForceUpdate = () => {
								setForceUpdate((value) => !value);
							};
							RPM.treeCurrentSetSelectedItem = (node: Node) => {
								setCurrentSelectedItemNode(node);
								onSelectedItem?.(node, false);
							};
							await kind.onClick!(list);
						};
					}
					return customItem;
				}
			}
		});
	};

	const getDialog = () => {
		if (
			currentSelectedItemNode &&
			!cannotEdit &&
			constructorType &&
			constructorType !== Model.Checkable &&
			isOpenDialog
		) {
			const selectedNode = currentSelectedItemNode;
			const options = {
				isNew: newModel !== null,
				isOpen: isOpenDialog,
				setIsOpen: setIsOpenDialog,
				model: newModel ?? selectedNode.content,
				parent: selectedNode.parent,
				node: selectedNode,
				list,
				onAccept: handleAcceptDialog,
				onReject: handleRejectDialog,
				onLivePreview: onDialogLivePreview
					? (command: Model.MapObjectCommand | null) =>
							onDialogLivePreview(selectedNode, command, newModel !== null)
					: undefined,
				onModelLivePreview: onDialogModelLivePreview
					? (model: Model.Base | null) => onDialogModelLivePreview(model, newModel !== null)
					: undefined,
			};
			return renderDialog ? renderDialog(options) : options.model.getDialog(options);
		} else {
			return null;
		}
	};

	const getHeaders = () =>
		headers.length > 0 && (
			<div className='treeHeader'>
				{headers.map((label) => (
					<Flex one key={label}>
						{t(label)}
					</Flex>
				))}
			</div>
		);

	const content = (
		<>
			<Flex column spacedLarge fillWidth fillHeight>
				<div
					onDoubleClick={handleDoubleClick}
					onTouchEnd={(e) => doubleTapHandler(e, handleDoubleClick)}
					onMouseUp={handleContentMouseUp}
					onMouseLeave={blurOnMouseLeave ? handleContentMouseLeave : undefined}
					className={Utils.getClassName(
						{
							disabled,
							zeroHeightNoMobile: scrollable,
							focused: isFocused,
							rowActionsTree: !!rowActions,
							lineNumbersTree: showLineNumbers,
						},
						'tree',
					)}
					style={{
						minWidth: `${minWidth}px`,
						minHeight: `${minHeight}px`,
						width: `${width}px`,
						height: `${height}px`,
					}}
					ref={listRef}
				>
					<ContextMenu items={getContextMenuItems()} isFocused={isFocused} setIsFocused={handleSetFocus}>
						<Flex spaced>{getHeaders()}</Flex>
						{getItems()}
					</ContextMenu>
				</div>
				{showEditName && (
					<Flex spaced>
						<div className={Utils.getClassName({ disabledLabel: disabled || isEditNameDisabled() })}>
							{t('name')}:
						</div>
						{isLocalization ? (
							<InputLocalization
								key={nameInputKey}
								localization={currentSelectedItemNode?.content as Localization}
								onUpdate={() => setForceUpdate((value) => !value)}
								widthType={inputNameWidth}
								disabled={isEditNameDisabled()}
								onFocus={() => handleSetFocus(false)}
							/>
						) : (
							<InputText
								value={currentName}
								onChange={handleChangeName}
								widthType={inputNameWidth}
								disabled={isEditNameDisabled()}
								onFocus={() => handleSetFocus(false)}
							/>
						)}
					</Flex>
				)}
			</Flex>
			{getDialog()}
			{isDialogUpdateListSizeOpen && (
				<DialogUpdateListSize
					setIsOpen={setIsDialogUpdateListSizeOpen}
					initialSize={list.length}
					canBeEmpty={canBeEmpty}
					onAccept={handleAcceptUpdateListSize}
				/>
			)}
			{isDialogUpdateIDOpen && currentSelectedItemNode && (
				<DialogUpdateID
					setIsOpen={setIsDialogUpdateIDOpen}
					initialID={currentSelectedItemNode.content.id}
					onAccept={handleAcceptUpdateID}
				/>
			)}
		</>
	);

	return scrollable && !height ? (
		<Flex one column fillHeight>
			<Flex one column scrollable zeroHeight>
				{content}
			</Flex>
		</Flex>
	) : (
		content
	);
}

export default Tree;
