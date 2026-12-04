/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { ChangeEvent, FocusEvent, useEffect, useLayoutEffect, useRef } from 'react';
import { Utils } from '../common';
import '../styles/TextArea.css';

type Props = {
	text?: string;
	onChange: (t: string) => void;
	triggerInsertText?: string[] | null;
	setTriggerInsertText?: (t: string[] | null) => void;
	disabled?: boolean;
	fillHeight?: boolean;
	smallDefaultHeight?: boolean;
	placeholder?: string;
};

function TextArea({
	text,
	onChange,
	triggerInsertText,
	setTriggerInsertText,
	disabled = false,
	fillHeight = false,
	smallDefaultHeight = false,
	placeholder,
}: Props) {
	const textareaRef = useRef<HTMLTextAreaElement>(null);
	const selectionRef = useRef<{ start: number; end: number } | null>(null);
	const pendingSelectionRef = useRef<{ text: string; start: number; end: number } | null>(null);

	const applyPendingSelection = () => {
		const textarea = textareaRef.current;
		const pending = pendingSelectionRef.current;
		if (textarea && pending && textarea.value === pending.text) {
			textarea.focus();
			textarea.setSelectionRange(pending.start, pending.end);
			pendingSelectionRef.current = null;
		}
	};

	const saveSelection = () => {
		const textarea = textareaRef.current;
		if (textarea) {
			selectionRef.current = { start: textarea.selectionStart, end: textarea.selectionEnd };
		}
	};

	const insertTextAtCaret = (insertedText: string[]) => {
		const textarea = textareaRef.current;
		if (textarea) {
			const currentText = text ?? '';
			const saved = selectionRef.current;
			const startPos = Math.min(saved ? saved.start : textarea.selectionStart, currentText.length);
			const endPos = Math.min(Math.max(saved ? saved.end : textarea.selectionEnd, startPos), currentText.length);
			const text1 = insertedText[0];
			const text2 = insertedText[1] ?? '';
			const newText =
				currentText.substring(0, startPos) +
				text1 +
				currentText.substring(startPos, endPos) +
				text2 +
				currentText.substring(endPos);
			const newStart = startPos + text1.length;
			const newEnd = newStart + endPos - startPos;
			selectionRef.current = { start: newStart, end: newEnd };
			pendingSelectionRef.current = { text: newText, start: newStart, end: newEnd };
			onChange(newText);
			setTimeout(applyPendingSelection, 0);
		}
	};

	const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
		pendingSelectionRef.current = null;
		onChange(e.target.value);
		selectionRef.current = { start: e.target.selectionStart, end: e.target.selectionEnd };
	};

	const handleBlur = (e: FocusEvent<HTMLTextAreaElement, Element>) => {
		if (e.relatedTarget?.tagName !== 'INPUT') {
			e.target.focus();
		}
	};

	useLayoutEffect(() => {
		applyPendingSelection();
	}, [text]);

	useEffect(() => {
		if (triggerInsertText && setTriggerInsertText) {
			insertTextAtCaret(triggerInsertText);
			setTriggerInsertText(null);
		}
	}, [triggerInsertText]);

	return (
		<textarea
			className={Utils.getClassName({ fillHeight, smallDefaultHeight })}
			ref={textareaRef}
			value={text}
			onChange={handleChange}
			onBlur={handleBlur}
			onSelect={saveSelection}
			onKeyUp={saveSelection}
			onMouseUp={saveSelection}
			spellCheck='false'
			disabled={disabled}
			placeholder={placeholder}
		/>
	);
}

export default TextArea;
