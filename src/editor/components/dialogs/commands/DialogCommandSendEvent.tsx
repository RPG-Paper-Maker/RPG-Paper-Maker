/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DYNAMIC_VALUE_OPTIONS_TYPE, Utils } from '../../../common';
import { Project } from '../../../core/Project';
import { Model, Scene } from '../../../Editor';
import useStateBool from '../../../hooks/useStateBool';
import useStateDynamicValue from '../../../hooks/useStateDynamicValue';
import useStateNumber from '../../../hooks/useStateNumber';
import { MapObjectCommandType } from '../../../models';
import Checkbox from '../../Checkbox';
import DynamicValueSelector from '../../DynamicValueSelector';
import Flex from '../../Flex';
import Form, { Label, Value } from '../../Form';
import Groupbox from '../../Groupbox';
import PanelObjectEvent, { PanelObjectEventRef } from '../../panels/PanelObjectEvent';
import RadioButton from '../../RadioButton';
import RadioGroup from '../../RadioGroup';
import TooltipInformation from '../../TooltipInformation';
import Dialog, { Z_INDEX_LEVEL } from '../Dialog';
import FooterCancelOK from '../footers/FooterCancelOK';
import { CommandProps } from '../models';

export enum SELECTION_TARGET_TYPE {
	ALL,
	DETECTION,
	OBJECT,
}

function DialogCommandSendEvent({ commandKind, setIsOpen, list, onAccept, onReject }: CommandProps) {
	const { t } = useTranslation();

	const panelObjectEventRef = useRef<PanelObjectEventRef>(null);

	const [selectionTargetType, setSelectionTargetType] = useStateNumber();
	const [detectionID] = useStateDynamicValue();
	const [senderCantReceive, setSenderCantReceive] = useStateBool();
	const [onlyTheClosest, setOnlyTheClosest] = useStateBool();
	const [onlyReacting, setOnlyReacting] = useStateBool();
	const [objectID] = useStateDynamicValue();
	const [event] = useState<Model.MapObjectEvent>(new Model.MapObjectEvent());
	const [isStockLastObjectID, setIsStockLastObjectID] = useStateBool();
	const [stockLastObjectIDVariable] = useStateDynamicValue();
	const [, setTrigger] = useStateBool();

	const objectsList = Scene.Map.getCurrentMapObjectsList();
	const isDetection = selectionTargetType === SELECTION_TARGET_TYPE.DETECTION;
	const isObject = selectionTargetType === SELECTION_TARGET_TYPE.OBJECT;

	const initialize = () => {
		detectionID.updateToDefaultDatabase(Project.current!.systems.detections);
		objectID.updateToDefaultDatabase(-1);
		stockLastObjectIDVariable.updateToDefaultVariable(1);
		let scr = true;
		let otc = false;
		let oir = false;
		if (list) {
			const iterator = Utils.generateIterator();
			const selection = list[iterator.i++] as SELECTION_TARGET_TYPE;
			setSelectionTargetType(selection);
			switch (selection) {
				case SELECTION_TARGET_TYPE.DETECTION:
					detectionID.updateCommand(list, iterator);
					scr = Utils.initializeBoolCommand(list, iterator);
					otc = Utils.initializeBoolCommand(list, iterator);
					oir = Utils.initializeBoolCommand(list, iterator);
					break;
				case SELECTION_TARGET_TYPE.OBJECT:
					objectID.updateCommand(list, iterator);
					break;
			}
			panelObjectEventRef.current?.initialize(list, iterator);
			const checked = iterator.i < list.length && Utils.initializeBoolCommand(list, iterator);
			setIsStockLastObjectID(checked);
			if (checked) {
				stockLastObjectIDVariable.updateCommand(list, iterator);
			}
		} else {
			setSelectionTargetType(SELECTION_TARGET_TYPE.DETECTION);
			panelObjectEventRef.current?.initialize();
			setIsStockLastObjectID(false);
		}
		setSenderCantReceive(scr);
		setOnlyTheClosest(otc);
		setOnlyReacting(oir);
		setTrigger((v) => !v);
	};

	const handleAccept = async () => {
		setIsOpen(false);
		const newList: MapObjectCommandType[] = [];
		newList.push(selectionTargetType);
		switch (selectionTargetType) {
			case SELECTION_TARGET_TYPE.DETECTION:
				detectionID.getCommand(newList);
				newList.push(Utils.boolToNum(senderCantReceive));
				newList.push(Utils.boolToNum(onlyTheClosest));
				newList.push(Utils.boolToNum(onlyTheClosest && onlyReacting));
				break;
			case SELECTION_TARGET_TYPE.OBJECT:
				objectID.getCommand(newList);
				break;
		}
		panelObjectEventRef.current?.accept(newList);
		newList.push(Utils.boolToNum(isStockLastObjectID));
		if (isStockLastObjectID) {
			stockLastObjectIDVariable.getCommand(newList);
		}
		onAccept(Model.MapObjectCommand.createCommand(commandKind, newList));
	};

	const handleReject = async () => {
		setIsOpen(false);
		onReject();
	};

	useLayoutEffect(() => {
		initialize();
	}, []);

	return (
		<Dialog
			title={`${t('send.event')}...`}
			isOpen
			footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
			onClose={handleReject}
			initialHeight='500px'
			zIndex={Z_INDEX_LEVEL.LAYER_TWO}
		>
			<Flex column spacedLarge fillWidth fillHeight>
				<Groupbox title={t('target')}>
					<RadioGroup selected={selectionTargetType} onChange={setSelectionTargetType}>
						<Form>
							<Label hideColon>
								<RadioButton value={SELECTION_TARGET_TYPE.ALL}>{t('all')}</RadioButton>
							</Label>
							<Value />
							<Label>
								<RadioButton value={SELECTION_TARGET_TYPE.DETECTION}>{t('detection.id')}</RadioButton>
							</Label>
							<Value>
								<Flex columnMobile spaced>
									<DynamicValueSelector
										value={detectionID}
										optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.DATABASE}
										databaseOptions={Project.current!.systems.detections}
										disabled={!isDetection}
									/>
									<Flex spaced>
										<Checkbox
											isChecked={senderCantReceive}
											onChange={setSenderCantReceive}
											disabled={!isDetection}
										>
											{t('sender.cant.receive')}
										</Checkbox>
										<TooltipInformation
											text={t('tooltip.sender.cant.receive')}
											disabled={!isDetection}
										/>
									</Flex>
									<Flex spaced>
										<Checkbox
											isChecked={onlyTheClosest}
											onChange={setOnlyTheClosest}
											disabled={!isDetection}
										>
											{t('only.the.closest')}
										</Checkbox>
										<TooltipInformation
											text={t('tooltip.only.the.closest')}
											disabled={!isDetection}
										/>
									</Flex>
									<Flex spaced>
										<Checkbox
											isChecked={onlyReacting}
											onChange={setOnlyReacting}
											disabled={!isDetection || !onlyTheClosest}
										>
											{t('only.if.reacting.to.this.event')}
										</Checkbox>
										<TooltipInformation
											text={t('tooltip.only.if.reacting.to.this.event')}
											disabled={!isDetection || !onlyTheClosest}
										/>
									</Flex>
								</Flex>
							</Value>
							<Label>
								<RadioButton value={SELECTION_TARGET_TYPE.OBJECT}>{t('object.id')}</RadioButton>
							</Label>
							<Value>
								<DynamicValueSelector
									value={objectID}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.DATABASE}
									databaseOptions={objectsList}
									disabled={!isObject}
								/>
							</Value>
						</Form>
					</RadioGroup>
				</Groupbox>
				<Groupbox title={t('event')}>
					<PanelObjectEvent event={event} isNew={!list} ref={panelObjectEventRef} />
				</Groupbox>
				<Flex spaced centerV>
					<Checkbox isChecked={isStockLastObjectID} onChange={setIsStockLastObjectID}>
						{t('stock.last.object.id.in.variable')}
					</Checkbox>
					<DynamicValueSelector
						value={stockLastObjectIDVariable}
						optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER}
						disabled={!isStockLastObjectID}
					/>
				</Flex>
			</Flex>
		</Dialog>
	);
}

export default DialogCommandSendEvent;
