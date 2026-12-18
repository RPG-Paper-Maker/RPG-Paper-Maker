/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import React, { Children, cloneElement, JSX, useEffect, useRef, useState } from 'react';
import { Utils } from '../common';
import '../styles/Menu.css';

type Props = {
	children: JSX.Element | JSX.Element[];
	horizontal?: boolean;
	isActivable?: boolean;
	activeIndex?: number;
	setActiveIndex?: (v: number) => void;
	isVisible?: boolean;
	openOnClick?: boolean;
};

function Menu({
	children,
	horizontal = false,
	isActivable = false,
	activeIndex = 0,
	setActiveIndex,
	isVisible = true,
	openOnClick = false,
}: Props) {
	const [triggerCloseAll, setTriggerCloseAll] = useState(false);
	const [openedIndex, setOpenedIndex] = useState(-1);
	const refMenu = useRef<HTMLDivElement>(null);

	const items = Children.map(children, (child, index) => {
		if (
			!React.isValidElement<{
				triggerCloseAll: boolean;
				setTriggerCloseAll: React.Dispatch<React.SetStateAction<boolean>>;
				isActivable: boolean;
				active: boolean;
				setActiveIndex: ((v: number) => void) | undefined;
				index: number;
				isRoot: boolean;
				openOnClick: boolean;
				openedIndex: number;
				setOpenedIndex: (v: number) => void;
			}>(child) ||
			child.type === React.Fragment
		) {
			return child; // Don't clone if it's a fragment
		}

		return cloneElement(child, {
			triggerCloseAll,
			setTriggerCloseAll,
			isActivable,
			active: isActivable && activeIndex === index,
			setActiveIndex,
			index,
			isRoot: true,
			openOnClick,
			openedIndex,
			setOpenedIndex,
		});
	});

	useEffect(() => {
		if (triggerCloseAll) {
			setTriggerCloseAll(false);
			setOpenedIndex(-1);
		}
	}, [triggerCloseAll]);

	useEffect(() => {
		if (!openOnClick || openedIndex === -1) {
			return;
		}
		const handleMouseDown = (e: MouseEvent) => {
			if (refMenu.current && !refMenu.current.contains(e.target as Node)) {
				setOpenedIndex(-1);
			}
		};
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				setOpenedIndex(-1);
			}
		};
		const handleBlur = () => {
			setOpenedIndex(-1);
		};
		document.addEventListener('mousedown', handleMouseDown);
		window.addEventListener('keydown', handleKeyDown);
		window.addEventListener('blur', handleBlur);
		return () => {
			document.removeEventListener('mousedown', handleMouseDown);
			window.removeEventListener('keydown', handleKeyDown);
			window.removeEventListener('blur', handleBlur);
		};
	}, [openOnClick, openedIndex]);

	return (
		<div ref={refMenu} className={Utils.getClassName({ menuHorizontal: horizontal, hidden: !isVisible }, 'menu')}>
			{items}
		</div>
	);
}

export default Menu;
