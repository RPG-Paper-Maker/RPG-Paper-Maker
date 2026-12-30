/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Model } from '../../../Editor';
import { DYNAMIC_VALUE_OPTIONS_TYPE, EVENT_COMMAND_KIND, SONG_KIND } from '../../../common';
import { Node } from '../../../core/Node';
import { Project } from '../../../core/Project';
import useStateBool from '../../../hooks/useStateBool';
import useStateDynamicValue from '../../../hooks/useStateDynamicValue';
import useStateNumber from '../../../hooks/useStateNumber';
import useStateString from '../../../hooks/useStateString';
import Button from '../../Button';
import Checkbox from '../../Checkbox';
import Dropdown from '../../Dropdown';
import DynamicValueSelector from '../../DynamicValueSelector';
import Flex from '../../Flex';
import Groupbox from '../../Groupbox';
import InputLocalization from '../../InputLocalization';
import InputNumber from '../../InputNumber';
import InputText from '../../InputText';
import PlaySongSelector, { PlaySongSelectorRef } from '../../PlaySongSelector';
import TooltipInformation from '../../TooltipInformation';
import Tree from '../../Tree';
import Dialog, { Z_INDEX_LEVEL } from '../../dialogs/Dialog';
import DialogEnterNameOptions from '../../dialogs/DialogEnterNameOptions';
import DialogCommandSetDialogBoxOptions from '../../dialogs/commands/DialogCommandSetDialogBoxOptions';
import FooterNoYes from '../../dialogs/footers/FooterNoYes';

const PanelSystem = forwardRef((props, ref) => {
	const { t } = useTranslation();

	const playCursorSoundSelectorRef = useRef<PlaySongSelectorRef>(null);
	const playConfirmationSoundSelectorRef = useRef<PlaySongSelectorRef>(null);
	const playCancelSoundSelectorRef = useRef<PlaySongSelectorRef>(null);
	const playImpossibleSoundSelectorRef = useRef<PlaySongSelectorRef>(null);

	const [focusFirst, setFocustFirst] = useState(false);
	const [isDialogDefaultDialogBoxOptionsOpen, setIsDialogDefaultDialogBoxOptionsOpen] = useState(false);
	const [isDialogEnterNameOptionsOpen, setIsDialogEnterNameOptionOpen] = useState(false);
	const [isSquareSizeWarningOpen, setIsSquareSizeWarningOpen] = useState(false);
	const [shouldClearCollisions, setShouldClearCollisions] = useState(false);
	const [projectName, setProjectName] = useState(new Model.Localization());
	const [windowWidth, setWindowWidth] = useStateNumber();
	const [windowHeight, setWindowHeight] = useStateNumber();
	const [screenWindow, setScreenWindow] = useStateNumber();
	const [antialias, setAntialias] = useStateBool();
	const [advancedShadows, setAdvancedShadows] = useStateBool();
	const [isMouseControls, setIsMouseControls] = useStateBool();
	const [squareSize, setSquareSize] = useStateNumber();
	const [rayPortionsEngine, setRayPortionsEngine] = useStateNumber();
	const [rayPortionsIngame, setRayPortionsIngame] = useStateNumber();
	const [rayPortionsSmallDetails, setRayPortionsSmallDetails] = useStateNumber();
	const [mountainCollisionHeight] = useStateDynamicValue();
	const [mountainCollisionAngle] = useStateDynamicValue();
	const [climbingSpeed] = useStateDynamicValue();
	const [silhouetteOnBlockView] = useStateDynamicValue();
	const [moveCameraOnBlockView] = useStateDynamicValue();
	const [moveCameraOnlyWalls, setMoveCameraOnlyWalls] = useStateBool();
	const [silhouetteColorID] = useStateDynamicValue();
	const [silhouetteOpacity] = useStateDynamicValue();
	const [silhouetteFollowers, setSilhouetteFollowers] = useStateBool();
	const [silhouetteMapObjects, setSilhouetteMapObjects] = useStateBool();
	const [silhouetteMountains, setSilhouetteMountains] = useStateBool();
	const [caterpillarMaxPartyMembers] = useStateDynamicValue();
	const [caterpillarFirstIndex] = useStateDynamicValue();
	const [caterpillarOffset] = useStateDynamicValue();
	const [mapFrameDuration] = useStateDynamicValue();
	const [frames, setFrames] = useStateNumber();
	const [battlersFrames, setBattlersFrames] = useStateNumber();
	const [battlersFrameDuration, setBattlersFrameDuration] = useStateString();
	const [battlersFrameAttackingDuration, setBattlersFrameAttackingDuration] = useStateString();
	const [battlersRows, setBattlersRows] = useStateNumber();
	const [battlersMenuScale, setBattlersMenuScale] = useStateNumber();
	const [autotilesFrames, setAutotilesFrames] = useStateNumber();
	const [autotilesFrameDuration, setAutotilesFrameDuration] = useStateNumber();
	const [dialogBoxbOptions] = useState(new Model.MapObjectCommand());
	const [facesetsSizeWidth, setFacesetsSizeWidth] = useStateNumber();
	const [facesetsSizeHeight, setFacesetsSizeHeight] = useStateNumber();
	const [facesetScalingWidth, setFacesetScalingWidth] = useStateNumber();
	const [facesetScalingHeight, setFacesetScalingHeight] = useStateNumber();
	const [iconsSize, setIconsSize] = useStateNumber();
	const [statusIconsScale, setStatusIconsScale] = useStateNumber();
	const [statusIconsSpacing, setStatusIconsSpacing] = useStateNumber();
	const [saveSlots, setSaveSlots] = useStateNumber();
	const [priceSoldItem] = useStateDynamicValue();
	const [enterNameTable, setEnterNameTable] = useState<string[][]>([]);
	const [fontSizes, setFontSizes] = useState<Node[]>([]);
	const [fontNames, setFontNames] = useState<Node[]>([]);
	const [colors, setColors] = useState<Node[]>([]);
	const [windowSkins, setWindowSkins] = useState<Node[]>([]);
	const [currencies, setCurrencies] = useState<Node[]>([]);
	const [speeds, setSpeeds] = useState<Node[]>([]);
	const [detections, setDetections] = useState<Node[]>([]);
	const [cameraProperties, setCameraProperties] = useState<Node[]>([]);
	const [frequencies, setFrequencies] = useState<Node[]>([]);
	const [skyboxes, setSkyboxes] = useState<Node[]>([]);
	const [initialPartyMembers, setInitialPartyMembers] = useState<Node[]>([]);
	const squareSizeBeforeChange = useRef(0);

	const initialize = () => {
		const systems = Project.current!.systems;
		setFocustFirst(true);
		setProjectName(systems.projectName.clone());
		setWindowWidth(systems.windowWidth);
		setWindowHeight(systems.windowHeight);
		setScreenWindow(systems.isScreenWindow ? 0 : 1);
		setAntialias(systems.antialias);
		setAdvancedShadows(systems.advancedShadows);
		setIsMouseControls(systems.isMouseControls);
		setSquareSize(systems.SQUARE_SIZE);
		squareSizeBeforeChange.current = systems.SQUARE_SIZE;
		setShouldClearCollisions(false);
		setRayPortionsEngine(systems.PORTIONS_RAY);
		setRayPortionsIngame(systems.portionsRayIngame);
		setRayPortionsSmallDetails(systems.portionsRaySmallDetails);
		mountainCollisionHeight.copy(systems.mountainCollisionHeight);
		mountainCollisionAngle.copy(systems.mountainCollisionAngle);
		climbingSpeed.copy(systems.climbingSpeed);
		silhouetteOnBlockView.copy(systems.silhouetteOnBlockView);
		moveCameraOnBlockView.copy(systems.moveCameraOnBlockView);
		setMoveCameraOnlyWalls(systems.moveCameraOnlyWalls);
		silhouetteColorID.copy(systems.silhouetteColorID);
		silhouetteOpacity.copy(systems.silhouetteOpacity);
		setSilhouetteFollowers(systems.silhouetteFollowers);
		setSilhouetteMapObjects(systems.silhouetteMapObjects);
		setSilhouetteMountains(systems.silhouetteMountains);
		caterpillarMaxPartyMembers.copy(systems.caterpillarMaxPartyMembers);
		caterpillarFirstIndex.copy(systems.caterpillarFirstIndex);
		caterpillarOffset.copy(systems.caterpillarOffset);
		mapFrameDuration.copy(systems.mapFrameDuration);
		setFrames(systems.FRAMES);
		setBattlersFrames(systems.battlersFrames);
		setBattlersFrameDuration(systems.battlersFrameDuration);
		setBattlersFrameAttackingDuration(systems.battlersFrameAttackingDuration);
		setBattlersRows(systems.battlersRows);
		setBattlersMenuScale(systems.battlersMenuScale);
		setAutotilesFrames(systems.autotilesFrames);
		setAutotilesFrameDuration(systems.autotilesFrameDuration);
		playCursorSoundSelectorRef.current?.initialize(systems.soundCursor);
		playConfirmationSoundSelectorRef.current?.initialize(systems.soundConfirmation);
		playCancelSoundSelectorRef.current?.initialize(systems.soundCancel);
		playImpossibleSoundSelectorRef.current?.initialize(systems.soundImpossible);
		dialogBoxbOptions.copy(systems.dialogBoxbOptions);
		setFacesetsSizeWidth(systems.facesetsSizeWidth);
		setFacesetsSizeHeight(systems.facesetsSizeHeight);
		setFacesetScalingWidth(systems.facesetScalingWidth);
		setFacesetScalingHeight(systems.facesetScalingHeight);
		setIconsSize(systems.iconsSize);
		setStatusIconsScale(systems.statusIconsScale);
		setStatusIconsSpacing(systems.statusIconsSpacing);
		setSaveSlots(systems.saveSlots);
		priceSoldItem.copy(systems.priceSoldItem);
		setEnterNameTable(systems.enterNameTable);
		setFontSizes(Node.createList(systems.fontSizes));
		setFontNames(Node.createList(systems.fontNames));
		setColors(Node.createList(systems.colors));
		setWindowSkins(Node.createList(systems.windowSkins));
		setCurrencies(Node.createList(systems.currencies));
		setSpeeds(Node.createList(systems.speeds));
		setDetections(Node.createList(systems.detections));
		setCameraProperties(Node.createList(systems.cameraProperties));
		setFrequencies(Node.createList(systems.frequencies));
		setSkyboxes(Node.createList(systems.skyboxes));
		setInitialPartyMembers(Node.createList(systems.initialPartyMembers));
	};

	const handleClickDefaultDialogBoxOptions = () => {
		setIsDialogDefaultDialogBoxOptionsOpen(true);
	};

	const handleAcceptDefaultDialogBoxOptions = (command: Model.MapObjectCommand) => {
		dialogBoxbOptions.copy(command);
	};

	const handleClickEnterNameOptions = () => {
		setIsDialogEnterNameOptionOpen(true);
	};

	const handleAcceptEnterNameOptions = (options: string[][]) => {
		setEnterNameTable(options);
	};

	const handleSquareSizeBlur = (value: number) => {
		if (value !== squareSizeBeforeChange.current) {
			setIsSquareSizeWarningOpen(true);
		}
	};

	const handleRejectSquareSizeWarning = () => {
		setSquareSize(squareSizeBeforeChange.current);
		setIsSquareSizeWarningOpen(false);
	};

	const handleAcceptSquareSizeWarning = () => {
		setShouldClearCollisions(true);
		squareSizeBeforeChange.current = squareSize;
		setIsSquareSizeWarningOpen(false);
	};

	const accept = () => {
		const systems = Project.current!.systems;
		if (shouldClearCollisions) {
			for (const pictures of Project.current!.pictures.list.values()) {
				for (const picture of pictures) {
					picture.collisions.clear();
				}
			}
		}
		systems.projectName = projectName.clone();
		systems.windowWidth = windowWidth;
		systems.windowHeight = windowHeight;
		systems.isScreenWindow = screenWindow === 0;
		systems.antialias = antialias;
		systems.advancedShadows = advancedShadows;
		systems.isMouseControls = isMouseControls;
		systems.SQUARE_SIZE = squareSize;
		systems.PORTIONS_RAY = rayPortionsEngine;
		systems.portionsRayIngame = rayPortionsIngame;
		systems.portionsRaySmallDetails = rayPortionsSmallDetails;
		systems.mountainCollisionHeight.copy(mountainCollisionHeight);
		systems.mountainCollisionAngle.copy(mountainCollisionAngle);
		systems.climbingSpeed.copy(climbingSpeed);
		systems.silhouetteOnBlockView.copy(silhouetteOnBlockView);
		systems.moveCameraOnBlockView.copy(moveCameraOnBlockView);
		systems.moveCameraOnlyWalls = moveCameraOnlyWalls;
		systems.silhouetteColorID.copy(silhouetteColorID);
		systems.silhouetteOpacity.copy(silhouetteOpacity);
		systems.silhouetteFollowers = silhouetteFollowers;
		systems.silhouetteMapObjects = silhouetteMapObjects;
		systems.silhouetteMountains = silhouetteMountains;
		systems.caterpillarMaxPartyMembers.copy(caterpillarMaxPartyMembers);
		systems.caterpillarFirstIndex.copy(caterpillarFirstIndex);
		systems.caterpillarOffset.copy(caterpillarOffset);
		systems.mapFrameDuration.copy(mapFrameDuration);
		systems.FRAMES = frames;
		systems.battlersFrames = battlersFrames;
		systems.battlersFrameDuration = battlersFrameDuration;
		systems.battlersFrameAttackingDuration = battlersFrameAttackingDuration;
		systems.battlersRows = battlersRows;
		systems.battlersMenuScale = battlersMenuScale;
		systems.autotilesFrames = autotilesFrames;
		systems.autotilesFrameDuration = autotilesFrameDuration;
		playCursorSoundSelectorRef.current!.accept(systems.soundCursor);
		playConfirmationSoundSelectorRef.current!.accept(systems.soundConfirmation);
		playCancelSoundSelectorRef.current!.accept(systems.soundCancel);
		playImpossibleSoundSelectorRef.current!.accept(systems.soundImpossible);
		systems.dialogBoxbOptions.copy(dialogBoxbOptions);
		systems.facesetsSizeWidth = facesetsSizeWidth;
		systems.facesetsSizeHeight = facesetsSizeHeight;
		systems.facesetScalingWidth = facesetScalingWidth;
		systems.facesetScalingHeight = facesetScalingHeight;
		systems.iconsSize = iconsSize;
		systems.statusIconsScale = statusIconsScale;
		systems.statusIconsSpacing = statusIconsSpacing;
		systems.saveSlots = saveSlots;
		systems.priceSoldItem.copy(priceSoldItem);
		systems.enterNameTable = enterNameTable;
		systems.fontSizes = Node.createListFromNodes(fontSizes);
		systems.fontNames = Node.createListFromNodes(fontNames);
		systems.colors = Node.createListFromNodes(colors);
		systems.windowSkins = Node.createListFromNodes(windowSkins);
		systems.currencies = Node.createListFromNodes(currencies);
		systems.speeds = Node.createListFromNodes(speeds);
		systems.frequencies = Node.createListFromNodes(frequencies);
		systems.detections = Node.createListFromNodes(detections);
		systems.cameraProperties = Node.createListFromNodes(cameraProperties);
		systems.skyboxes = Node.createListFromNodes(skyboxes);
		systems.initialPartyMembers = Node.createListFromNodes(initialPartyMembers);
		return shouldClearCollisions;
	};

	useImperativeHandle(ref, () => ({
		initialize,
		accept,
	}));

	useLayoutEffect(() => {
		initialize();
	}, []);

	return (
		<>
			<Flex columnMobile spacedLarge>
				<Flex column spacedLarge>
					<Flex column spaced>
						<div>{t('game.name')}:</div>
						<InputLocalization
							localization={projectName}
							focusFirst={focusFirst}
							setFocustFirst={setFocustFirst}
						/>
					</Flex>
					<Groupbox title={t('game.resolution')}>
						<Flex column spacedLarge>
							<Dropdown
								selectedID={screenWindow}
								onChange={setScreenWindow}
								options={Model.Base.SCREEN_RESOLUTION_OPTIONS}
								translateOptions
								fillWidth
							/>
							{screenWindow !== 1 && (
								<Flex spacedLarge>
									<Flex column spaced>
										<div>{t('width')}:</div>
										<InputNumber value={windowWidth} onChange={setWindowWidth} />
									</Flex>
									<Flex column spaced>
										<div>{t('height')}:</div>
										<InputNumber value={windowHeight} onChange={setWindowHeight} />
									</Flex>
								</Flex>
							)}
							<Flex spaced centerV>
								<div>{t('native.resolution')}: 1280x720</div>
								<TooltipInformation text={t('tooltip.native.resolution')} />
							</Flex>
							<Checkbox isChecked={antialias} onChange={setAntialias}>
								{t('antialiasing')}
							</Checkbox>
							<Flex spaced centerV>
								<Checkbox isChecked={advancedShadows} onChange={setAdvancedShadows}>
									{t('advanced.shadows.setting')}
								</Checkbox>
								<TooltipInformation text={t('tooltip.advanced.shadows.project')} />
							</Flex>
							<Checkbox isChecked={isMouseControls} onChange={setIsMouseControls}>
								{t('mouse.controls')}
							</Checkbox>
						</Flex>
					</Groupbox>
					<Groupbox title={t('map.properties')}>
						<Flex column spacedLarge>
							<Flex column spaced>
								<div>
									{t('square.size')} ({t('in.px')}):
								</div>
								<InputNumber
									value={squareSize}
									onChange={setSquareSize}
									onBlur={handleSquareSizeBlur}
									min={1}
									max={999}
								/>
							</Flex>
							<Flex column spaced>
								<div>
									{t('ray.portions')} ({t('editor')}):
								</div>
								<InputNumber
									value={rayPortionsEngine}
									onChange={setRayPortionsEngine}
									min={1}
									max={20}
								/>
							</Flex>
							<Flex column spaced>
								<div>
									{t('ray.portions')} ({t('ingame')}):
								</div>
								<InputNumber
									value={rayPortionsIngame}
									onChange={setRayPortionsIngame}
									min={1}
									max={20}
								/>
							</Flex>
							<Flex column spaced>
								<div>
									{t('ray.portions.small.details')} ({t('ingame')}):
								</div>
								<InputNumber
									value={rayPortionsSmallDetails}
									onChange={setRayPortionsSmallDetails}
									min={1}
									max={20}
								/>
							</Flex>
							<Flex column spaced>
								<div>
									{t('mountain.collision.height.limit.1')} {t('mountain.collision.height.limit.2')}:
								</div>
								<DynamicValueSelector
									value={mountainCollisionHeight}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER}
								/>
							</Flex>
							<Flex column spaced>
								<div>
									{t('mountain.collision.angle.limit.1')} {t('mountain.collision.angle.limit.2')}:
								</div>
								<DynamicValueSelector
									value={mountainCollisionAngle}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER_DECIMAL}
								/>
							</Flex>
							<Flex column spaced>
								<div>{t('climbing.speed')}:</div>
								<DynamicValueSelector
									value={climbingSpeed}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER_DECIMAL}
								/>
							</Flex>
						</Flex>
					</Groupbox>
					<Groupbox title={t('caterpillar')}>
						<Flex column spacedLarge>
							<Flex column spaced>
								<Flex spaced centerV>
									<div>{t('caterpillar.max.party.members')}:</div>
									<TooltipInformation text={t('tooltip.caterpillar.max.party.members')} />
								</Flex>
								<DynamicValueSelector
									value={caterpillarMaxPartyMembers}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER}
									min={0}
								/>
							</Flex>
							<Flex column spaced>
								<Flex spaced centerV>
									<div>{t('caterpillar.first.index')}:</div>
									<TooltipInformation text={t('tooltip.caterpillar.first.index')} />
								</Flex>
								<DynamicValueSelector
									value={caterpillarFirstIndex}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER}
									min={0}
								/>
							</Flex>
							<Flex column spaced>
								<Flex spaced centerV>
									<div>{t('caterpillar.offset')}:</div>
									<TooltipInformation text={t('tooltip.caterpillar.offset')} />
								</Flex>
								<DynamicValueSelector
									value={caterpillarOffset}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER}
								/>
							</Flex>
						</Flex>
					</Groupbox>
					<Groupbox
						title={
							<Flex spaced centerV>
								{t('show.hero.silhouette')}
								<TooltipInformation text={t('tooltip.when.view.blocked')} />
							</Flex>
						}
					>
						<Flex column spacedLarge>
							<Flex column spaced>
								<div>{t('activated')}:</div>
								<DynamicValueSelector
									value={silhouetteOnBlockView}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.SWITCH}
								/>
							</Flex>
							<Flex column spaced>
								<div>{t('color.id')}:</div>
								<DynamicValueSelector
									value={silhouetteColorID}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.DATABASE}
									databaseOptions={Project.current!.systems.colors}
								/>
							</Flex>
							<Flex column spaced>
								<div>{t('opacity')}:</div>
								<DynamicValueSelector
									value={silhouetteOpacity}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER_DECIMAL}
									min={0}
									max={1}
								/>
							</Flex>
							<Checkbox isChecked={silhouetteFollowers} onChange={setSilhouetteFollowers}>
								{t('silhouette.followers')}
							</Checkbox>
							<Checkbox isChecked={silhouetteMapObjects} onChange={setSilhouetteMapObjects}>
								{t('silhouette.map.objects')}
							</Checkbox>
							<Flex spaced centerV>
								<Checkbox isChecked={silhouetteMountains} onChange={setSilhouetteMountains}>
									{t('silhouette.mountains')}
								</Checkbox>
								<TooltipInformation text={t('tooltip.silhouette.mountains')} />
							</Flex>
						</Flex>
					</Groupbox>
					<Groupbox
						title={
							<Flex spaced centerV>
								{t('move.camera.on.block.view')}
								<TooltipInformation text={t('tooltip.when.view.blocked')} />
							</Flex>
						}
					>
						<Flex column spacedLarge>
							<Flex column spaced>
								<div>{t('activated')}:</div>
								<DynamicValueSelector
									value={moveCameraOnBlockView}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.SWITCH}
								/>
							</Flex>
							<Flex spaced centerV>
								<Checkbox isChecked={moveCameraOnlyWalls} onChange={setMoveCameraOnlyWalls}>
									{t('move.camera.only.walls')}
								</Checkbox>
								<TooltipInformation text={t('tooltip.move.camera.only.walls')} />
							</Flex>
						</Flex>
					</Groupbox>
					<Groupbox title={t('frames')}>
						<Flex column spacedLarge>
							<Flex column spaced>
								<div>{t('map.frame.duration')}:</div>
								<DynamicValueSelector
									value={mapFrameDuration}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER}
								/>
							</Flex>
							<Flex column spaced>
								<div>{t('animation.frames')}:</div>
								<InputNumber value={frames} onChange={setFrames} min={1} />
							</Flex>
							<Flex column spaced>
								<div>{t('battlers.frames')}:</div>
								<InputNumber value={battlersFrames} onChange={setBattlersFrames} min={1} />
							</Flex>
							<Flex column spaced>
								<div>{t('battlers.frame.duration')}:</div>
								<InputText value={battlersFrameDuration} onChange={setBattlersFrameDuration} />
							</Flex>
							<Flex column spaced>
								<div>{t('battlers.frame.attacking.duration')}:</div>
								<InputText
									value={battlersFrameAttackingDuration}
									onChange={setBattlersFrameAttackingDuration}
								/>
							</Flex>
							<Flex column spaced>
								<div>{t('battlers.rows')}:</div>
								<InputNumber value={battlersRows} onChange={setBattlersRows} min={1} />
							</Flex>
							<Flex column spaced>
								<div>{t('battlers.menu.scale')}:</div>
								<InputNumber
									value={battlersMenuScale}
									onChange={setBattlersMenuScale}
									min={0.1}
									decimals
								/>
							</Flex>
							<Flex column spaced>
								<div>{t('autotiles.frames')}:</div>
								<InputNumber value={autotilesFrames} onChange={setAutotilesFrames} min={1} />
							</Flex>
							<Flex column spaced>
								<div>{t('autotiles.frame.duration')}:</div>
								<InputNumber value={autotilesFrameDuration} onChange={setAutotilesFrameDuration} />
							</Flex>
						</Flex>
					</Groupbox>
					<Groupbox title={t('global.sounds')}>
						<Flex column spacedLarge>
							<Flex column spaced>
								<div>{t('cursor')}:</div>
								<PlaySongSelector songKind={SONG_KIND.SOUND} ref={playCursorSoundSelectorRef} />
							</Flex>
							<Flex column spaced>
								<div>{t('confirmation')}:</div>
								<PlaySongSelector songKind={SONG_KIND.SOUND} ref={playConfirmationSoundSelectorRef} />
							</Flex>
							<Flex column spaced>
								<div>{t('cancel')}:</div>
								<PlaySongSelector songKind={SONG_KIND.SOUND} ref={playCancelSoundSelectorRef} />
							</Flex>
							<Flex column spaced>
								<div>{t('impossible')}:</div>
								<PlaySongSelector songKind={SONG_KIND.SOUND} ref={playImpossibleSoundSelectorRef} />
							</Flex>
						</Flex>
					</Groupbox>
					<Groupbox title={t('other.options')}>
						<Flex column spacedLarge>
							<Flex column spaced>
								<div>{t('default.dialog.box.options')}:</div>
								<Button onClick={handleClickDefaultDialogBoxOptions}>{t('select')}...</Button>
								{isDialogDefaultDialogBoxOptionsOpen && (
									<DialogCommandSetDialogBoxOptions
										commandKind={EVENT_COMMAND_KIND.SET_DIALOG_BOX_OPTIONS}
										setIsOpen={setIsDialogDefaultDialogBoxOptionsOpen}
										list={dialogBoxbOptions.command}
										onAccept={handleAcceptDefaultDialogBoxOptions}
										onReject={() => {}}
										isSystemDefault
									/>
								)}
							</Flex>
							<Flex column spaced>
								<div>
									{t('faceset.size')} ({t('in.px')}):
								</div>
								<Flex spacedLarge>
									<Flex column spaced>
										<div>{t('width')}:</div>
										<InputNumber value={facesetsSizeWidth} onChange={setFacesetsSizeWidth} />
									</Flex>
									<Flex column spaced>
										<div>{t('height')}:</div>
										<InputNumber value={facesetsSizeHeight} onChange={setFacesetsSizeHeight} />
									</Flex>
								</Flex>
							</Flex>
							<Flex column spaced>
								<div>
									{t('faceset.scaling')} ({t('in.px')}):
								</div>
								<Flex spacedLarge>
									<Flex column spaced>
										<div>{t('width')}:</div>
										<InputNumber value={facesetScalingWidth} onChange={setFacesetScalingWidth} />
									</Flex>
									<Flex column spaced>
										<div>{t('height')}:</div>
										<InputNumber value={facesetScalingHeight} onChange={setFacesetScalingHeight} />
									</Flex>
								</Flex>
							</Flex>
							<Flex column spaced>
								<div>
									{t('icons.size')} ({t('in.px')}):
								</div>
								<InputNumber value={iconsSize} onChange={setIconsSize} />
							</Flex>
							<Flex column spaced>
								<div>{t('status.icons.scale')}:</div>
								<InputNumber
									value={statusIconsScale}
									onChange={setStatusIconsScale}
									min={0.1}
									decimals
								/>
							</Flex>
							<Flex column spaced>
								<div>
									{t('status.icons.spacing')} ({t('in.px')}):
								</div>
								<InputNumber value={statusIconsSpacing} onChange={setStatusIconsSpacing} min={0} />
							</Flex>
							<Flex column spaced>
								<div>{t('max.number.save.slots')}:</div>
								<InputNumber value={saveSlots} onChange={setSaveSlots} />
							</Flex>
							<Flex column spaced>
								<div>
									{t('price.sold.item')} ({t('of.default.price')}):
								</div>
								<DynamicValueSelector
									value={priceSoldItem}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER_DECIMAL}
								/>
							</Flex>
							<Button onClick={handleClickEnterNameOptions}>{t('enter.name.options')}...</Button>
						</Flex>
					</Groupbox>
				</Flex>
				<Flex column spaced fillWidth>
					<Flex columnMobile one spaced>
						<Flex one>
							<Groupbox title={t('font.sizes')} fillWidth>
								<Flex one fillHeight>
									<Tree constructorType={Model.FontSize} list={fontSizes} scrollable />
								</Flex>
							</Groupbox>
						</Flex>
						<Flex one>
							<Groupbox title={t('font.names')} fillWidth>
								<Flex one fillHeight>
									<Tree constructorType={Model.FontName} list={fontNames} scrollable />
								</Flex>
							</Groupbox>
						</Flex>
						<Flex one>
							<Groupbox title={t('colors')} fillWidth>
								<Flex one fillHeight>
									<Tree constructorType={Model.Color} list={colors} scrollable />
								</Flex>
							</Groupbox>
						</Flex>
					</Flex>
					<Flex columnMobile one spaced>
						<Flex one>
							<Groupbox title={t('window.skins')} fillWidth>
								<Flex one fillHeight>
									<Tree constructorType={Model.WindowSkin} list={windowSkins} scrollable />
								</Flex>
							</Groupbox>
						</Flex>
						<Flex one>
							<Groupbox title={t('currencies')} fillWidth>
								<Flex one fillHeight>
									<Tree constructorType={Model.Currency} list={currencies} scrollable canBeEmpty />
								</Flex>
							</Groupbox>
						</Flex>
						<Flex one>
							<Groupbox title={t('speeds')} fillWidth>
								<Flex one fillHeight>
									<Tree constructorType={Model.Speed} list={speeds} scrollable />
								</Flex>
							</Groupbox>
						</Flex>
					</Flex>
					<Flex columnMobile one spaced>
						<Flex one>
							<Groupbox title={t('detections')} fillWidth>
								<Flex one fillHeight>
									<Tree constructorType={Model.Detection} list={detections} scrollable />
								</Flex>
							</Groupbox>
						</Flex>
						<Flex one>
							<Groupbox title={t('camera.properties')} fillWidth>
								<Flex one fillHeight>
									<Tree constructorType={Model.CameraProperty} list={cameraProperties} scrollable />
								</Flex>
							</Groupbox>
						</Flex>
						<Flex one>
							<Groupbox title={t('frequencies')} fillWidth>
								<Flex one fillHeight>
									<Tree constructorType={Model.Frequency} list={frequencies} scrollable />
								</Flex>
							</Groupbox>
						</Flex>
					</Flex>
					<Flex columnMobile one spaced>
						<Flex one>
							<Groupbox title={t('skyboxes')} fillWidth>
								<Flex one fillHeight>
									<Tree constructorType={Model.Skybox} list={skyboxes} scrollable />
								</Flex>
							</Groupbox>
						</Flex>
						<Flex one>
							<Groupbox title={t('initial.party.members')} fillWidth>
								<Flex one fillHeight>
									<Tree
										constructorType={Model.InitialPartyMember}
										list={initialPartyMembers}
										scrollable
									/>
								</Flex>
							</Groupbox>
						</Flex>
						<Flex one />
					</Flex>
				</Flex>
			</Flex>
			{isDialogEnterNameOptionsOpen && (
				<DialogEnterNameOptions
					setIsOpen={setIsDialogEnterNameOptionOpen}
					options={enterNameTable}
					onAccept={handleAcceptEnterNameOptions}
				/>
			)}
			{isSquareSizeWarningOpen && (
				<Dialog
					title={t('warning')}
					isOpen
					zIndex={Z_INDEX_LEVEL.LAYER_TOP}
					footer={<FooterNoYes onNo={handleRejectSquareSizeWarning} onYes={handleAcceptSquareSizeWarning} />}
					onClose={handleRejectSquareSizeWarning}
				>
					<div className='warning'>{t('warning.square.size.update')}</div>
				</Dialog>
			)}
		</>
	);
});

PanelSystem.displayName = 'PanelSystem';

export default PanelSystem;
