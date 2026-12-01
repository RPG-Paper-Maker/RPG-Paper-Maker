/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { COMMAND_MOVE_KIND, DYNAMIC_VALUE_OPTIONS_TYPE, Utils } from '../../../common';
import { Project } from '../../../core/Project';
import { Model } from '../../../Editor';
import useStateBool from '../../../hooks/useStateBool';
import useStateDynamicValue from '../../../hooks/useStateDynamicValue';
import { MapObjectCommandType } from '../../../models';
import DynamicValueSelector from '../../DynamicValueSelector';
import Flex from '../../Flex';
import Dialog, { Z_INDEX_LEVEL } from '../Dialog';
import FooterCancelOK from '../footers/FooterCancelOK';

type Props = {
	setIsOpen: (b: boolean) => void;
	model: Model.Base;
	isNew: boolean;
	onAccept: () => void;
	onReject?: () => void;
};

function DialogCommandMoveObjectChangeSpeedFrequency({ setIsOpen, model, isNew, onAccept, onReject }: Props) {
	const command = model as Model.MapObjectCommandMove;

	const { t } = useTranslation();

	const [value] = useStateDynamicValue();
	const [, setTrigger] = useStateBool();

	const isSpeed = command.getKind() === COMMAND_MOVE_KIND.CHANGE_SPEED;
	const isAnimationSpeed = command.getKind() === COMMAND_MOVE_KIND.CHANGE_ANIMATION_SPEED;
	const databaseOptions = isAnimationSpeed
		? Model.Speed.getAnimationSpeedOptions()
		: isSpeed
			? Project.current!.systems.speeds
			: Project.current!.systems.frequencies;
	const title = isAnimationSpeed ? 'change.animation.speed' : isSpeed ? 'change.speed' : 'change.frequency';
	const label = isAnimationSpeed ? 'animation.speed' : isSpeed ? 'speed' : 'frequency';

	const initialize = () => {
		if (isNew) {
			value.updateToDefaultDatabase(databaseOptions);
		} else {
			const iterator = Utils.generateIterator();
			iterator.i += 2;
			value.updateCommand(command.command, iterator);
		}
		setTrigger((v) => !v);
	};

	const handleAccept = async () => {
		const list: MapObjectCommandType[] = [command.getKind()];
		if (!isNew) {
			list.push(command.command[1]);
		}
		value.getCommand(list);
		command.command = list;
		setIsOpen(false);
		onAccept();
	};

	const handleReject = async () => {
		onReject?.();
		setIsOpen(false);
	};

	useLayoutEffect(() => {
		initialize();
	}, []);

	return (
		<Dialog
			title={`${t(title)}...`}
			isOpen
			footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
			onClose={handleReject}
			zIndex={Z_INDEX_LEVEL.LAYER_TWO}
		>
			<Flex spaced centerV>
				<div>{t(label)}:</div>
				<DynamicValueSelector
					value={value}
					optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.DATABASE}
					databaseOptions={databaseOptions}
				/>
			</Flex>
		</Dialog>
	);
}

export default DialogCommandMoveObjectChangeSpeedFrequency;
