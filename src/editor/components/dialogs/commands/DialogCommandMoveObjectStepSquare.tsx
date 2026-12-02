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
import { DYNAMIC_VALUE_OPTIONS_TYPE, Utils } from '../../../common';
import { Model } from '../../../Editor';
import useStateDynamicValue from '../../../hooks/useStateDynamicValue';
import useStateNumber from '../../../hooks/useStateNumber';
import { MapObjectCommandType } from '../../../models';
import Dropdown from '../../Dropdown';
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

function DialogCommandMoveObjectStepSquare({ setIsOpen, model, onAccept, onReject }: Props) {
	const command = model as Model.MapObjectCommandMove;

	const { t } = useTranslation();

	const [squareStepMoveType, setSquareStepMoveType] = useStateNumber();
	const [movePixels] = useStateDynamicValue();

	const initialize = () => {
		const iterator = Utils.generateIterator();
		iterator.i++;
		const kind = Number(command.command[iterator.i++] ?? 0);
		setSquareStepMoveType(kind);
		if (kind === 2) {
			movePixels.updateCommand(command.command, iterator);
		} else {
			movePixels.updateToDefaultNumber(1);
		}
	};

	const handleAccept = async () => {
		const list: MapObjectCommandType[] = [command.getKind(), squareStepMoveType];
		if (squareStepMoveType === 2) {
			movePixels.getCommand(list);
		}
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
			title={`${t('step.square.moves')}...`}
			isOpen
			footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
			onClose={handleReject}
			zIndex={Z_INDEX_LEVEL.LAYER_TWO}
		>
			<Flex column spaced>
				<Dropdown
					selectedID={squareStepMoveType}
					onChange={setSquareStepMoveType}
					options={Model.Base.SQUARE_STEP_OPTIONS}
					translateOptions
				/>
				<Flex spaced centerV className={squareStepMoveType === 2 ? undefined : 'visibilityHidden'}>
					<DynamicValueSelector value={movePixels} optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER} />
					{t('px')}
				</Flex>
			</Flex>
		</Dialog>
	);
}

export default DialogCommandMoveObjectStepSquare;
