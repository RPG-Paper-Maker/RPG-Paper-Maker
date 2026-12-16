/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { ReactNode, useEffect, useMemo, useState } from 'react';
import { HiChevronDown, HiChevronRight } from 'react-icons/hi';
import { Utils } from '../common';
import { Node } from '../core/Node';
import { Project } from '../core/Project';
import { Model } from '../Editor';
import '../styles/TreeItem.css';
import Checkbox from './Checkbox';
import Flex from './Flex';

export type TreeRowAction = {
	icon: ReactNode;
	title?: string;
	onClick: (node: Node) => void;
	isVisible?: (node: Node) => boolean;
};

type Props = {
	node: Node;
	index?: number;
	level?: number;
	selected?: boolean;
	onSwitchExpanded: (id: number, expanded: boolean) => void;
	onMouseDown: (node: Node, event: React.MouseEvent) => void;
	onDragStart?: (event: React.DragEvent, node: Node) => void;
	onDragEnd?: () => void;
	onDragOver?: (event: React.DragEvent, node: Node) => void;
	onDragLeave?: (event: React.DragEvent) => void;
	onDrop?: (event: React.DragEvent, node: Node) => void;
	draggable?: boolean;
	headers?: string[];
	doNotShowID?: boolean;
	hideCheck?: boolean;
	isCutSource?: boolean;
	hideTooltip?: boolean;
	tooltip?: string;
	text?: ReactNode;
	rowActions?: TreeRowAction[];
	lineNumber?: number | null;
};

function TreeItem({
	node,
	level = 0,
	selected = false,
	onSwitchExpanded,
	onMouseDown,
	onDragStart,
	onDragEnd,
	onDragOver,
	onDragLeave,
	onDrop,
	draggable = false,
	headers,
	doNotShowID = false,
	hideCheck = false,
	isCutSource = false,
	hideTooltip = false,
	tooltip,
	text,
	rowActions,
	lineNumber,
}: Props) {
	const [expanded, setExpanded] = useState(node.expanded);
	const [isChecked, setIsChecked] = useState((node.content as Model.Checkable).checked ?? false);

	const isCheckable = useMemo(
		() => !hideCheck && node.content instanceof Model.Checkable && node.content.id !== -1,
		[hideCheck, node],
	);

	const handleCheck = (b: boolean) => {
		(node.content as Model.Checkable).checked = b;
		setIsChecked(b);
	};

	const handleMouseDown = (event: React.MouseEvent) => {
		onMouseDown(node, event);
	};

	const handleMouseDownSwitchExpand = (event: React.MouseEvent) => {
		onSwitchExpanded(node.content.id, !expanded);
		setExpanded((value) => !value);
		handleMouseDown(event);
	};

	useEffect(() => {
		if (isCheckable) {
			setIsChecked((node.content as Model.Checkable).checked);
		}
	}, [node, isCheckable]);

	useEffect(() => {
		if (node.expanded !== expanded) {
			node.expanded = expanded;
			Project.current!.treeMaps.save().catch(console.error);
		}
	}, [node, expanded]);

	const getString = () => {
		if (text !== undefined) {
			return text;
		}
		if (headers && headers.length > 0) {
			return node.toStrings().map((value, index) => (
				<Flex one spaced className='textEllipsis' key={headers[index]} title={hideTooltip ? undefined : value}>
					{value}
				</Flex>
			));
		} else {
			const name =
				text ?? (doNotShowID ? `${Model.Base.STRING_START} ${node.content.getName()}` : node.toString());
			return (
				<Flex
					one
					spaced
					className='textEllipsis'
					title={hideTooltip ? undefined : (tooltip ?? (typeof name === 'string' ? name : undefined))}
				>
					{name}
				</Flex>
			);
		}
	};

	return (
		<div
			className={Utils.getClassName({ selected }, 'treeItem noSelectText')}
			style={{
				paddingLeft: `calc(var(--tree-gutter, 0px) + ${5 + level * 15}px)`,
				opacity: isCutSource || node.isPreview ? 0.5 : 1,
			}}
			onMouseDown={handleMouseDown}
			onDragStart={(event: React.DragEvent) => onDragStart?.(event, node)}
			onDragEnd={onDragEnd}
			onDragOver={(event: React.DragEvent) => onDragOver?.(event, node)}
			onDragLeave={onDragLeave}
			onDrop={(event: React.DragEvent) => onDrop?.(event, node)}
			draggable={draggable}
		>
			{lineNumber !== undefined && <span className='treeItemLine'>{lineNumber ?? ''}</span>}
			{isCheckable && <Checkbox isChecked={isChecked} onChange={handleCheck} />}
			{node.canExpand() &&
				(expanded ? (
					<HiChevronDown onMouseDown={handleMouseDownSwitchExpand} />
				) : (
					<HiChevronRight onMouseDown={handleMouseDownSwitchExpand} />
				))}
			{node.getIcon()}
			{getString()}
			{rowActions && rowActions.some((action) => action.isVisible?.(node) !== false) && (
				<div className='treeItemActions'>
					{rowActions.map(
						(action, index) =>
							action.isVisible?.(node) !== false && (
								<div
									key={index}
									className='treeItemAction'
									title={action.title}
									onMouseDown={(event: React.MouseEvent) => {
										event.stopPropagation();
										action.onClick(node);
									}}
								>
									{action.icon}
								</div>
							),
					)}
				</div>
			)}
		</div>
	);
}

export default TreeItem;
