/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useEffect } from 'react';
import { COMMAND_MOVE_KIND, EVENT_COMMAND_KIND } from '../../../common';
import { Model } from '../../../Editor';
import { MapObjectCommandMove } from '../../../models';

const STEP_SQUARE_KINDS = [
	COMMAND_MOVE_KIND.MOVE_NORTH,
	COMMAND_MOVE_KIND.MOVE_SOUTH,
	COMMAND_MOVE_KIND.MOVE_WEST,
	COMMAND_MOVE_KIND.MOVE_EAST,
	COMMAND_MOVE_KIND.MOVE_NORTH_WEST,
	COMMAND_MOVE_KIND.MOVE_NORTH_EAST,
	COMMAND_MOVE_KIND.MOVE_SOUTH_WEST,
	COMMAND_MOVE_KIND.MOVE_SOUTH_EAST,
	COMMAND_MOVE_KIND.MOVE_RANDOM,
	COMMAND_MOVE_KIND.MOVE_HERO,
	COMMAND_MOVE_KIND.MOVE_OPPOSITE_HERO,
	COMMAND_MOVE_KIND.MOVE_FRONT,
	COMMAND_MOVE_KIND.MOVE_BACK,
];
import DialogCommandMoveObjectChangeGraphics from '../commands/DialogCommandMoveObjectChangeGraphics';
import DialogCommandMoveObjectChangeSpeedFrequency from '../commands/DialogCommandMoveObjectChangeSpeedFrequency';
import DialogCommandMoveObjectJump from '../commands/DialogCommandMoveObjectJump';
import DialogCommandMoveObjectStepSquare from '../commands/DialogCommandMoveObjectStepSquare';
import DialogCommandMoveObjectUpdateTransformations from '../commands/DialogCommandMoveObjectUpdateTransformations';
import DialogCommandPlaySong from '../commands/DialogCommandPlaySong';
import DialogCommandScript from '../commands/DialogCommandScript';
import DialogCommandWait from '../commands/DialogCommandWait';

type Props = {
	setIsOpen: (b: boolean) => void;
	model: Model.Base;
	isNew: boolean;
	onAccept: () => void;
	onReject: () => void;
	onModelLivePreview?: (model: Model.Base | null) => void;
};

function DialogMapObjectCommandMove({ setIsOpen, model, isNew, onAccept, onReject, onModelLivePreview }: Props) {
	const command = model as MapObjectCommandMove;

	const getDialogCommand = () => {
		const options = {
			setIsOpen,
			model,
			isNew,
			onAccept,
			onReject,
		};
		if (command.command && STEP_SQUARE_KINDS.includes(command.getKind())) {
			return <DialogCommandMoveObjectStepSquare {...options} />;
		}
		switch (command.command && command.getKind()) {
			case COMMAND_MOVE_KIND.JUMP:
				return <DialogCommandMoveObjectJump {...options} />;
			case COMMAND_MOVE_KIND.CHANGE_SPEED:
			case COMMAND_MOVE_KIND.CHANGE_ANIMATION_SPEED:
			case COMMAND_MOVE_KIND.CHANGE_FREQUENCY:
				return <DialogCommandMoveObjectChangeSpeedFrequency {...options} />;
			case COMMAND_MOVE_KIND.CHANGE_GRAPHICS:
				return <DialogCommandMoveObjectChangeGraphics {...options} />;
			case COMMAND_MOVE_KIND.UPDATE_TRANSFORMATIONS:
				return <DialogCommandMoveObjectUpdateTransformations {...options} onLiveChange={onModelLivePreview} />;
			case COMMAND_MOVE_KIND.WAIT:
			case COMMAND_MOVE_KIND.PLAY_SOUND:
			case COMMAND_MOVE_KIND.SCRIPT: {
				const kind = command.getKind();
				const list = command.command.slice(1);
				const handleAcceptCommand = (c: Model.MapObjectCommand) => {
					command.command = [kind, ...(c.command as string[])];
					onAccept();
				};
				const commandOptions = {
					setIsOpen,
					list: isNew ? undefined : list,
					onAccept: handleAcceptCommand,
					onReject,
				};
				switch (kind) {
					case COMMAND_MOVE_KIND.PLAY_SOUND:
						return <DialogCommandPlaySong commandKind={EVENT_COMMAND_KIND.PLAY_SOUND} {...commandOptions} />;
					case COMMAND_MOVE_KIND.SCRIPT:
						return <DialogCommandScript commandKind={EVENT_COMMAND_KIND.SCRIPT} {...commandOptions} />;
					default:
						return <DialogCommandWait commandKind={EVENT_COMMAND_KIND.WAIT} {...commandOptions} />;
				}
			}
			default:
				return null;
		}
	};

	useEffect(() => {
		if (
			!command.command ||
			![
				...STEP_SQUARE_KINDS,
				COMMAND_MOVE_KIND.JUMP,
				COMMAND_MOVE_KIND.CHANGE_SPEED,
				COMMAND_MOVE_KIND.CHANGE_ANIMATION_SPEED,
				COMMAND_MOVE_KIND.CHANGE_FREQUENCY,
				COMMAND_MOVE_KIND.CHANGE_GRAPHICS,
				COMMAND_MOVE_KIND.UPDATE_TRANSFORMATIONS,
				COMMAND_MOVE_KIND.WAIT,
				COMMAND_MOVE_KIND.PLAY_SOUND,
				COMMAND_MOVE_KIND.SCRIPT,
			].includes(command.getKind())
		) {
			onReject();
			setIsOpen(false);
		}
	}, []);

	return getDialogCommand();
}

export default DialogMapObjectCommandMove;
