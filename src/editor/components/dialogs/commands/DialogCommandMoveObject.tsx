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
import { ArrayUtils, COMMAND_MOVE_KIND, DYNAMIC_VALUE_OPTIONS_TYPE, EVENT_COMMAND_KIND, Utils } from '../../../common';
import { Node } from '../../../core/Node';
import { Model, Scene } from '../../../Editor';
import useLivePreview from '../../../hooks/useLivePreview';
import useStateBool from '../../../hooks/useStateBool';
import useStateDynamicValue from '../../../hooks/useStateDynamicValue';
import useStateNumber from '../../../hooks/useStateNumber';
import { Base, MapObjectCommandType } from '../../../models';
import Button from '../../Button';
import Checkbox from '../../Checkbox';
import Dropdown from '../../Dropdown';
import DynamicValueSelector from '../../DynamicValueSelector';
import Flex from '../../Flex';
import Groupbox from '../../Groupbox';
import TooltipInformation from '../../TooltipInformation';
import Tree from '../../Tree';
import Dialog, { Z_INDEX_LEVEL } from '../Dialog';
import FooterCancelOK from '../footers/FooterCancelOK';
import { CommandProps } from '../models';
import DialogCommandMoveObjectChangeGraphics from './DialogCommandMoveObjectChangeGraphics';
import DialogCommandMoveObjectChangeSpeedFrequency from './DialogCommandMoveObjectChangeSpeedFrequency';
import DialogCommandMoveObjectJump from './DialogCommandMoveObjectJump';
import DialogCommandMoveObjectUpdateTransformations from './DialogCommandMoveObjectUpdateTransformations';
import DialogCommandPlaySong from './DialogCommandPlaySong';
import DialogCommandScript from './DialogCommandScript';
import DialogCommandWait from './DialogCommandWait';

function DialogCommandMoveObject({ commandKind, setIsOpen, list, onAccept, onReject, onLivePreview }: CommandProps) {
	const { t } = useTranslation();

	const [isDialogJumpOpen, setIsDialogJumpOpen] = useState(false);
	const [isDialogChangeSpeedOpen, setIsDialogChangeSpeedOpen] = useState(false);
	const [isDialogChangeAnimationSpeedOpen, setIsDialogChangeAnimationSpeedOpen] = useState(false);
	const [isDialogChangeFrequencyOpen, setIsDialogChangeFrequencyOpen] = useState(false);
	const [isDialogChangeGraphicsOpen, setIsDialogChangeGraphicsOpen] = useState(false);
	const [isDialogWaitOpen, setIsDialogWaitOpen] = useState(false);
	const [isDialogPlaySoundOpen, setIsDialogPlaySoundOpen] = useState(false);
	const [isDialogScriptOpen, setIsDialogScriptOpen] = useState(false);
	const [objectID] = useStateDynamicValue();
	const [commands, setCommands] = useState<Node[]>([]);
	const [isIgnoreIfImpossible, setIsIgnoreIfImpossible] = useStateBool();
	const [isWaitEnd, setIsWaitEnd] = useStateBool();
	const [isWithCameraOrientation, setIsWithCameraOrientation] = useStateBool();
	const [squareStepMoveType, setSquareStepMoveType] = useStateNumber();
	const [movePixels] = useStateDynamicValue();
	const [objectOptionsType, setObjectOptionsType] = useStateNumber();
	const [isPermanent, setIsPermanent] = useStateBool();
	const [forcedCurrentSelectedItemIndex, setForcedCurrentSelectedItemIndex] = useState<number | null>(null);
	const [currentSelectedItemIndex, setCurrentSelectedItemIndex] = useStateNumber();
	const [jump, setJump] = useState<Model.MapObjectCommandMove>(
		Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.JUMP),
	);
	const [speed, setSpeed] = useState<Model.MapObjectCommandMove>(
		Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.CHANGE_SPEED),
	);
	const [animationSpeed, setAnimationSpeed] = useState<Model.MapObjectCommandMove>(
		Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.CHANGE_ANIMATION_SPEED),
	);
	const [frequency, setFrequency] = useState<Model.MapObjectCommandMove>(
		Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.CHANGE_FREQUENCY),
	);
	const [changeGraphics, setChangeGraphics] = useState<Model.MapObjectCommandMove>(
		Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.CHANGE_GRAPHICS),
	);
	const [updateTransformations, setUpdateTransformations] = useState<Model.MapObjectCommandMove>(
		Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.UPDATE_TRANSFORMATIONS),
	);
	const [isDialogUpdateTransformationsOpen, setIsDialogUpdateTransformationsOpen] = useState(false);
	const previewTransformations = useRef<Model.MapObjectCommandMove | null>(null);
	const previewEditedMove = useRef<Model.MapObjectCommandMove | null>(null);

	const objectsList = Scene.Map.getCurrentMapObjectsList();

	const initialize = () => {
		if (list) {
			const iterator = Utils.generateIterator();
			objectID.updateCommand(list, iterator);
			setIsIgnoreIfImpossible(Utils.initializeBoolCommand(list, iterator));
			setIsWaitEnd(Utils.initializeBoolCommand(list, iterator));
			setIsWithCameraOrientation(Utils.initializeBoolCommand(list, iterator));
			const commandsList: Node[] = [];
			while (iterator.i < list.length) {
				const move = new Model.MapObjectCommandMove();
				move.initialize(list, iterator);
				commandsList.push(Node.create(move));
			}
			setCommands(commandsList);
		} else {
			objectID.updateToDefaultDatabase(-1);
			setCommands(Node.createList([], false));
			setIsIgnoreIfImpossible(false);
			setIsWaitEnd(true);
			setIsWithCameraOrientation(false);
		}
		setSquareStepMoveType(0);
		movePixels.updateToDefaultNumber(1);
		setObjectOptionsType(0);
		setIsPermanent(false);
		setForcedCurrentSelectedItemIndex(0);
		setCurrentSelectedItemIndex(0);
		setIsDialogJumpOpen(false);
	};

	const addCommand = (command: Model.MapObjectCommandMove) => {
		const newIndex = currentSelectedItemIndex === -1 ? commands.length : currentSelectedItemIndex + 1;
		ArrayUtils.insertAt(commands, newIndex, Node.create(command));
		setForcedCurrentSelectedItemIndex(newIndex);
	};

	const addMoveStepSquare = (kind: COMMAND_MOVE_KIND) => {
		const command = Model.MapObjectCommandMove.createMove(kind);
		command.command.push(squareStepMoveType);
		if (squareStepMoveType === 2) {
			movePixels.getCommand(command.command);
		}
		addCommand(command);
	};

	const addMoveEmpty = (kind: COMMAND_MOVE_KIND) => {
		const command = Model.MapObjectCommandMove.createMove(kind);
		addCommand(command);
	};

	const addMoveOnOffPermanent = (kind: COMMAND_MOVE_KIND) => {
		const command = Model.MapObjectCommandMove.createMove(kind);
		command.command.push(Utils.boolToNum(objectOptionsType === 0));
		command.command.push(Utils.boolToNum(isPermanent));
		addCommand(command);
	};

	const handleSelectedItem = (node: Node | null) => {
		setCurrentSelectedItemIndex(node ? commands.indexOf(node) : commands.length - 1);
	};

	const handleClickJump = () => {
		setIsDialogJumpOpen(true);
	};

	const handleAcceptJump = () => {
		ArrayUtils.insertAt(jump.command, 1, squareStepMoveType === 0 ? 0 : 1);
		addCommand(jump);
		setJump(Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.JUMP));
	};

	const handleClickChangeSpeed = () => {
		setIsDialogChangeSpeedOpen(true);
	};

	const handleAcceptChangeSpeed = () => {
		ArrayUtils.insertAt(speed.command, 1, Utils.boolToNum(isPermanent));
		addCommand(speed);
		setSpeed(Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.CHANGE_SPEED));
	};

	const handleClickChangeAnimationSpeed = () => {
		setIsDialogChangeAnimationSpeedOpen(true);
	};

	const handleAcceptChangeAnimationSpeed = () => {
		ArrayUtils.insertAt(animationSpeed.command, 1, Utils.boolToNum(isPermanent));
		addCommand(animationSpeed);
		setAnimationSpeed(Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.CHANGE_ANIMATION_SPEED));
	};

	const handleClickChangeFrequency = () => {
		setIsDialogChangeFrequencyOpen(true);
	};

	const handleAcceptChangeFrequency = () => {
		ArrayUtils.insertAt(frequency.command, 1, Utils.boolToNum(isPermanent));
		addCommand(frequency);
		setFrequency(Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.CHANGE_FREQUENCY));
	};

	const handleClickChangeGraphics = () => {
		setIsDialogChangeGraphicsOpen(true);
	};

	const handleAcceptChangeGraphics = () => {
		addCommand(changeGraphics);
		setChangeGraphics(Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.CHANGE_GRAPHICS));
	};

	const handleAcceptUpdateTransformations = () => {
		previewTransformations.current = null;
		ArrayUtils.insertAt(updateTransformations.command, 1, Utils.boolToNum(isPermanent));
		addCommand(updateTransformations);
		setUpdateTransformations(Model.MapObjectCommandMove.createMove(COMMAND_MOVE_KIND.UPDATE_TRANSFORMATIONS));
	};

	const handleAcceptCommand = (command: Model.MapObjectCommand, kind: COMMAND_MOVE_KIND) => {
		const move = Model.MapObjectCommandMove.createMove(kind);
		move.command.push(...(command.command as string[]));
		addCommand(move);
	};

	const handleClickWait = () => {
		setIsDialogWaitOpen(true);
	};

	const handleAcceptWait = (command: Model.MapObjectCommand) => {
		handleAcceptCommand(command, COMMAND_MOVE_KIND.WAIT);
	};

	const handleClickPlaySound = () => {
		setIsDialogPlaySoundOpen(true);
	};

	const handleAcceptPlaySound = (command: Model.MapObjectCommand) => {
		handleAcceptCommand(command, COMMAND_MOVE_KIND.PLAY_SOUND);
	};

	const handleClickScript = () => {
		setIsDialogScriptOpen(true);
	};

	const handleAcceptScript = (command: Model.MapObjectCommand) => {
		handleAcceptCommand(command, COMMAND_MOVE_KIND.SCRIPT);
	};

	const buildCommand = () => {
		const newList: MapObjectCommandType[] = [];
		objectID.getCommand(newList);
		newList.push(Utils.boolToNum(isIgnoreIfImpossible));
		newList.push(Utils.boolToNum(isWaitEnd));
		newList.push(Utils.boolToNum(isWithCameraOrientation));
		const previewIndex = currentSelectedItemIndex === -1 ? commands.length : currentSelectedItemIndex + 1;
		commands.forEach((node, index) => {
			if (index === previewIndex && previewTransformations.current) {
				newList.push(...previewTransformations.current.command);
			}
			newList.push(
				...(
					(index === currentSelectedItemIndex && previewEditedMove.current
						? previewEditedMove.current
						: node.content) as Model.MapObjectCommandMove
				).command,
			);
		});
		if (previewIndex === commands.length && previewTransformations.current) {
			newList.push(...previewTransformations.current.command);
		}
		return Model.MapObjectCommand.createCommand(commandKind, newList);
	};

	useLivePreview(onLivePreview, buildCommand);

	const handleAccept = async () => {
		setIsOpen(false);
		onAccept(buildCommand());
	};

	const handleReject = async () => {
		setIsOpen(false);
		onReject();
	};

	useLayoutEffect(() => {
		initialize();
	}, []);

	return (
		<>
			<Dialog
				title={`${t('move.object')}...`}
				isOpen
				footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
				onClose={handleReject}
				initialWidth='950px'
				zIndex={Z_INDEX_LEVEL.LAYER_TWO}
			>
				<Flex column spacedLarge fillWidth>
					<Flex spaced>
						<div>{t('object.id')}:</div>
						<DynamicValueSelector
							value={objectID}
							optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.DATABASE}
							databaseOptions={objectsList}
						/>
					</Flex>
					<Flex columnMobile spaced>
						<Flex one fillWidth>
							<Flex column spaced one fillWidth>
								<Flex one zeroHeight>
									<Tree
										list={commands}
										constructorType={Model.MapObjectCommandMove}
										forcedCurrentSelectedItemIndex={forcedCurrentSelectedItemIndex}
										setForcedCurrentSelectedItemIndex={setForcedCurrentSelectedItemIndex}
										onSelectedItem={handleSelectedItem}
										onDialogModelLivePreview={(move) => {
											previewEditedMove.current = move as Model.MapObjectCommandMove | null;
										}}
										cannotUpdateListSize
										canBeEmpty
										canForcePasteAdd
										cannotAdd
										byIndex
									/>
								</Flex>
								<Flex spaced centerV>
									<Checkbox isChecked={isIgnoreIfImpossible} onChange={setIsIgnoreIfImpossible}>
										{t('ignore.if.impossible')}
									</Checkbox>
									<TooltipInformation text={t('tooltip.ignore.if.impossible')} />
								</Flex>
								<Flex spaced centerV>
									<Checkbox isChecked={isWaitEnd} onChange={setIsWaitEnd}>
										{t('wait.end')}
									</Checkbox>
									<TooltipInformation text={t('tooltip.wait.end')} />
								</Flex>
								<Flex spaced centerV>
									<Checkbox isChecked={isWithCameraOrientation} onChange={setIsWithCameraOrientation}>
										{t('with.camera.orientation')}
									</Checkbox>
									<TooltipInformation text={t('tooltip.with.camera.orientation')} />
								</Flex>
							</Flex>
						</Flex>
						<Groupbox title={t('moves')}>
							<Flex columnMobile spacedLarge>
								<Flex column spaced>
									<div>{t('step.square.moves')}:</div>
									<Dropdown
										selectedID={squareStepMoveType}
										onChange={setSquareStepMoveType}
										options={Model.Base.SQUARE_STEP_OPTIONS}
										translateOptions
									/>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_NORTH)}>
										{t('1.to.north')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_SOUTH)}>
										{t('1.to.south')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_WEST)}>
										{t('1.to.west')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_EAST)}>
										{t('1.to.east')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_NORTH_WEST)}>
										{t('1.to.north.west')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_NORTH_EAST)}>
										{t('1.to.north.east')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_SOUTH_WEST)}>
										{t('1.to.south-west')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_SOUTH_EAST)}>
										{t('1.to.south-east')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_RANDOM)}>
										{t('1.to.random')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_HERO)}>
										{t('1.to.hero')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_OPPOSITE_HERO)}>
										{t('1.opposite.to.hero')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_FRONT)}>
										{t('1.in.front')}
									</Button>
									<Button onClick={() => addMoveStepSquare(COMMAND_MOVE_KIND.MOVE_BACK)}>
										{t('1.back')}
									</Button>
									<Button onClick={handleClickJump}>{t('jump')}...</Button>
								</Flex>
								<Flex column spaced>
									<div>{t('change.direction')}:</div>
									<Flex
										spaced
										centerV
										className={squareStepMoveType === 2 ? undefined : 'visibilityHidden'}
									>
										<DynamicValueSelector
											value={movePixels}
											optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER}
										/>
										{t('px')}
									</Flex>
									<Button onClick={() => addMoveEmpty(COMMAND_MOVE_KIND.TURN_NORTH)}>
										{t('turn.north')}
									</Button>
									<Button onClick={() => addMoveEmpty(COMMAND_MOVE_KIND.TURN_SOUTH)}>
										{t('turn.south')}
									</Button>
									<Button onClick={() => addMoveEmpty(COMMAND_MOVE_KIND.TURN_WEST)}>
										{t('turn.west')}
									</Button>
									<Button onClick={() => addMoveEmpty(COMMAND_MOVE_KIND.TURN_EAST)}>
										{t('turn.east')}
									</Button>
									<Button disabled>Turn to North-West</Button>
									<Button disabled>Turn to North-East</Button>
									<Button disabled>Turn to South-West</Button>
									<Button disabled>Turn to South-East</Button>
									<Button disabled>Turn 45° right</Button>
									<Button disabled>Turn 45° left</Button>
									<Button onClick={() => addMoveEmpty(COMMAND_MOVE_KIND.TURN_90_RIGHT)}>
										{t('turn.90.right')}
									</Button>
									<Button onClick={() => addMoveEmpty(COMMAND_MOVE_KIND.TURN_90_LEFT)}>
										{t('turn.90.left')}
									</Button>
									<Button onClick={() => addMoveEmpty(COMMAND_MOVE_KIND.LOOK_AT_HERO)}>
										{t('look.at.hero')}
									</Button>
									<Button onClick={() => addMoveEmpty(COMMAND_MOVE_KIND.LOOK_AT_HERO_OPPOSITE)}>
										{t('look.at.hero.opposite')}
									</Button>
								</Flex>
								<Flex column spaced>
									<div>{t('change.object.options')}:</div>
									<Flex spaced>
										<Dropdown
											selectedID={objectOptionsType}
											onChange={setObjectOptionsType}
											options={Base.ON_OFF_OPTIONS}
										/>
										<Checkbox isChecked={isPermanent} onChange={setIsPermanent}>
											{t('permanent')}
										</Checkbox>
									</Flex>
									<Button onClick={handleClickChangeSpeed}>{t('change.speed')}...</Button>
									<Button onClick={handleClickChangeAnimationSpeed}>
										{t('change.animation.speed')}...
									</Button>
									<Button onClick={handleClickChangeFrequency}>{t('change.frequency')}...</Button>
									<Button onClick={() => addMoveOnOffPermanent(COMMAND_MOVE_KIND.MOVE_ANIMATION)}>
										{t('move.animation')}
									</Button>
									<Button onClick={() => addMoveOnOffPermanent(COMMAND_MOVE_KIND.STOP_ANIMATION)}>
										{t('stop.animation')}
									</Button>
									<Button onClick={() => addMoveOnOffPermanent(COMMAND_MOVE_KIND.CLIMB_ANIMATION)}>
										{t('climb.animation')}
									</Button>
									<Button onClick={() => addMoveOnOffPermanent(COMMAND_MOVE_KIND.FIX_DIRECTION)}>
										{t('direction.fix')}
									</Button>
									<Button onClick={() => addMoveOnOffPermanent(COMMAND_MOVE_KIND.THROUGH)}>
										{t('through')}
									</Button>
									<Button onClick={() => addMoveOnOffPermanent(COMMAND_MOVE_KIND.SET_WITH_CAMERA)}>
										{t('set.with.camera')}
									</Button>
									<Button onClick={() => addMoveOnOffPermanent(COMMAND_MOVE_KIND.PIXEL_OFFSET)}>
										{t('pixel.offset')}
									</Button>
									<Button onClick={() => addMoveOnOffPermanent(COMMAND_MOVE_KIND.KEEP_POSITION)}>
										{t('keep.position')}
									</Button>
									<Button onClick={handleClickChangeGraphics}>{t('change.graphics')}...</Button>
									<Button onClick={() => setIsDialogUpdateTransformationsOpen(true)}>
										{t('update.transformations')}...
									</Button>
									<Button onClick={handleClickWait}>{t('wait')}...</Button>
									<Button onClick={handleClickPlaySound}>{t('play.a.sound')}...</Button>
									<Button onClick={handleClickScript}>{t('script')}...</Button>
								</Flex>
							</Flex>
						</Groupbox>
					</Flex>
				</Flex>
			</Dialog>
			{isDialogJumpOpen && (
				<DialogCommandMoveObjectJump
					setIsOpen={setIsDialogJumpOpen}
					model={jump}
					onAccept={handleAcceptJump}
					isNew
				/>
			)}
			{isDialogChangeSpeedOpen && (
				<DialogCommandMoveObjectChangeSpeedFrequency
					setIsOpen={setIsDialogChangeSpeedOpen}
					model={speed}
					onAccept={handleAcceptChangeSpeed}
					isNew
				/>
			)}
			{isDialogChangeAnimationSpeedOpen && (
				<DialogCommandMoveObjectChangeSpeedFrequency
					setIsOpen={setIsDialogChangeAnimationSpeedOpen}
					model={animationSpeed}
					onAccept={handleAcceptChangeAnimationSpeed}
					isNew
				/>
			)}
			{isDialogChangeFrequencyOpen && (
				<DialogCommandMoveObjectChangeSpeedFrequency
					setIsOpen={setIsDialogChangeFrequencyOpen}
					model={frequency}
					onAccept={handleAcceptChangeFrequency}
					isNew
				/>
			)}
			{isDialogChangeGraphicsOpen && (
				<DialogCommandMoveObjectChangeGraphics
					setIsOpen={setIsDialogChangeGraphicsOpen}
					model={changeGraphics}
					onAccept={handleAcceptChangeGraphics}
					isNew
					permanent={isPermanent}
				/>
			)}
			{isDialogUpdateTransformationsOpen && (
				<DialogCommandMoveObjectUpdateTransformations
					setIsOpen={setIsDialogUpdateTransformationsOpen}
					model={updateTransformations}
					onAccept={handleAcceptUpdateTransformations}
					onLiveChange={(move) => {
						previewTransformations.current = move;
					}}
					permanent={isPermanent}
					isNew
				/>
			)}
			{isDialogWaitOpen && (
				<DialogCommandWait
					commandKind={EVENT_COMMAND_KIND.WAIT}
					setIsOpen={setIsDialogWaitOpen}
					onAccept={handleAcceptWait}
					onReject={() => {}}
				/>
			)}
			{isDialogPlaySoundOpen && (
				<DialogCommandPlaySong
					commandKind={EVENT_COMMAND_KIND.PLAY_SOUND}
					setIsOpen={setIsDialogPlaySoundOpen}
					onAccept={handleAcceptPlaySound}
					onReject={() => {}}
				/>
			)}
			{isDialogScriptOpen && (
				<DialogCommandScript
					commandKind={EVENT_COMMAND_KIND.SCRIPT}
					setIsOpen={setIsDialogScriptOpen}
					onAccept={handleAcceptScript}
					onReject={() => {}}
				/>
			)}
		</>
	);
}

export default DialogCommandMoveObject;
