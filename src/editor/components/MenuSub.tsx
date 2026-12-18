/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import React, { Children, cloneElement, JSX, ReactElement, ReactNode, useEffect, useRef, useState } from 'react';
import { Utils } from '../common';
import '../styles/MenuSub.css';

type Props = {
	children: ReactElement | ReactElement[];
	title?: string;
	icon?: ReactNode;
	isActivable?: boolean;
	active?: boolean;
	index?: number;
	disabled?: boolean;
	shortcut?: string[];
	isRoot?: boolean;
	setActiveIndex?: (v: number) => void;
	triggerCloseAll?: boolean;
	setTriggerCloseAll?: (v: boolean) => void;
	onClick?: () => void;
	openOnClick?: boolean;
	openedIndex?: number;
	setOpenedIndex?: (v: number) => void;
};

function MenuSub({
	children,
	title,
	icon,
	isActivable = false,
	active = false,
	index = 0,
	disabled = false,
	shortcut = [],
	isRoot = false,
	setActiveIndex,
	triggerCloseAll,
	setTriggerCloseAll,
	onClick,
	openOnClick = false,
	openedIndex = -1,
	setOpenedIndex,
}: Props) {
	const [testVisible, setTestVisible] = useState(false);
	const [subVisible, setSubVisible] = useState(false);
	const [isOpen, setIsOpen] = useState(false);
	const refMain = useRef<HTMLHeadingElement>(null);
	const refTitle = useRef<HTMLHeadingElement>(null);
	const refArrow = useRef<HTMLHeadingElement>(null);
	const refContent = useRef<HTMLHeadingElement>(null);

	const isClickMode = isRoot && openOnClick;
	const isClickOpened = isClickMode && openedIndex === index;

	const items = Children.map(children, (child: JSX.Element) =>
		cloneElement(child, {
			setTriggerCloseAll,
			onClick: (e: React.MouseEvent<HTMLElement, MouseEvent>): void => {
				if (child.props.onClick) {
					child.props.onClick(e);
				}
				if (isActivable && setActiveIndex) {
					setActiveIndex(index);
				}
			},
		}),
	);

	const handleMouseEnterTitle = () => {
		if (isClickMode) {
			if (!disabled && openedIndex !== -1) {
				setOpenedIndex?.(index);
			}
			return;
		}
		if (!disabled) {
			setSubVisible(true);
			setIsOpen(true);
		}
	};

	const handleMouseLeaveTitle = () => {
		if (isClickMode) {
			return;
		}
		setTestVisible(true);
		setIsOpen(false);
	};

	const handleMouseOverTitle = () => {
		if (!isClickMode && !disabled) {
			setSubVisible(true);
		}
	};

	const handleMouseLeaveContent = () => {
		if (isClickMode) {
			return;
		}
		setSubVisible(false);
		setIsOpen(false);
	};

	const handleMouseEnterContent = () => {
		if (isClickMode) {
			return;
		}
		setTestVisible(false);
		setIsOpen(true);
	};

	const handleClick = () => {
		if (!disabled) {
			if (isClickMode) {
				setOpenedIndex?.(isClickOpened ? -1 : index);
			}
			if (isActivable && setActiveIndex) {
				setActiveIndex(index);
			}
			onClick?.();
		}
	};

	useEffect(() => {
		if (refMain.current && refMain.current.parentElement) {
			if (!isRoot && refArrow.current) {
				refArrow.current.classList.add('arrowRight');
			}
			if (refTitle.current && refContent.current) {
				const rect = refTitle.current.getBoundingClientRect();
				let left = 0;
				let top = 0;
				if (isRoot) {
					left = rect.left;
					top = refTitle.current.offsetTop + refTitle.current.offsetHeight;
				} else {
					left = refTitle.current.offsetWidth;
					top = rect.top - rect.height;
				}
				refContent.current.style.top = `${top}px`;
				refContent.current.style.left = `${left}px`;
			}
		}
	});

	useEffect(() => {
		if (testVisible) {
			setTestVisible(false);
			setSubVisible(false);
		}
	}, [testVisible]);

	useEffect(() => {
		if (triggerCloseAll) {
			setIsOpen(false);
			setSubVisible(false);
			setTestVisible(false);
		}
	}, [triggerCloseAll]);

	const getShortcut = () => shortcut.join(' + ');

	return (
		<div ref={refMain} className='menuSub'>
			<div
				className={Utils.getClassName({ active, opened: isClickMode ? isClickOpened : isOpen, disabled }, 'title')}
				ref={refTitle}
				onMouseEnter={handleMouseEnterTitle}
				onMouseLeave={handleMouseLeaveTitle}
				onMouseOver={handleMouseOverTitle}
				onClick={handleClick}
			>
				{icon}
				{title}
				{getShortcut()}
				{!isRoot && <i ref={refArrow}></i>}
			</div>
			<div ref={refContent} className='absolute'>
				<div
					className='content'
					onMouseLeave={handleMouseLeaveContent}
					onMouseEnter={handleMouseEnterContent}
					hidden={isClickMode ? !isClickOpened : !subVisible}
				>
					{items}
				</div>
			</div>
		</div>
	);
}

export default MenuSub;
