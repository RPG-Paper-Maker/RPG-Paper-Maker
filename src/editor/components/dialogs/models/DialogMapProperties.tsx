/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { Data, Model, Scene } from '../../../Editor';
import { DYNAMIC_VALUE_OPTIONS_TYPE, EVENT_COMMAND_KIND, PICTURE_KIND, SONG_KIND, Utils } from '../../../common';
import { Node } from '../../../core/Node';
import { Project } from '../../../core/Project';
import { Position } from '../../../core/Position';
import {
	EngineSettings,
	getSimulationDialogSpacePercent,
	saveSimulationDialogSpacePercent,
} from '../../../data/EngineSettings';
import type { SimulationHudBridge, SimulationSession } from '../../../core/simulation';
import useStateBool from '../../../hooks/useStateBool';
import useStateDynamicValue from '../../../hooks/useStateDynamicValue';
import useStateNumber from '../../../hooks/useStateNumber';
import { RandomBattle, SELECTION_SKY_TYPE } from '../../../models';
import { RootState, setMapStartupReactionsOpen, setNeedsReloadMap } from '../../../store';
import AssetSelector, { ASSET_SELECTOR_TYPE } from '../../AssetSelector';
import Button from '../../Button';
import Checkbox from '../../Checkbox';
import TooltipInformation from '../../TooltipInformation';
import Dropdown from '../../Dropdown';
import DynamicValueSelector from '../../DynamicValueSelector';
import Flex from '../../Flex';
import Form, { Label, Value } from '../../Form';
import Groupbox from '../../Groupbox';
import InputLocalization from '../../InputLocalization';
import InputNumber from '../../InputNumber';
import PlaySongSelector, { PlaySongSelectorRef } from '../../PlaySongSelector';
import RadioButton from '../../RadioButton';
import RadioGroup from '../../RadioGroup';
import SliderDynamic from '../../SliderDynamic';
import Tab from '../../Tab';
import Tree from '../../Tree';
import PanelMapObject from '../../panels/PanelMapObject';
import type { PanelMapObjectRef, PlayCommandInfo } from '../../panels/PanelMapObject';
import Dialog from '../Dialog';
import DialogMapObjectLight from './DialogMapObjectLight';
import FooterCancelOK from '../footers/FooterCancelOK';

const DialogObjectCommandTest = lazy(() => import('../DialogObjectCommandTest'));
const ObjectCommandTestOverlay = lazy(() => import('../../ObjectCommandTestOverlay'));

function findStartupDetectionCommand(startupObject: Model.CommonObject): number[] | null {
	const visit = (nodes: Node[], commonReactionIDs: Set<number>): number[] | null => {
		for (const node of nodes) {
			const command = node.content as Model.MapObjectCommand;
			if (command.disabled) continue;
			if (command.kind === EVENT_COMMAND_KIND.SEND_EVENT && command.command[0] === 1) {
				return [...commonReactionIDs];
			}
			if (command.kind === EVENT_COMMAND_KIND.CALL_A_COMMON_REACTION) {
				const id = command.command[0] as number;
				if (!commonReactionIDs.has(id)) {
					const reaction = Model.Base.getByID(
						Project.current!.commonEvents.commonReactions,
						id,
					) as Model.CommonReaction | null;
					if (reaction) {
						const path = visit(reaction.commands, new Set([...commonReactionIDs, id]));
						if (path) return path;
					}
				}
			}
			const path = visit(node.children, commonReactionIDs);
			if (path) return path;
		}
		return null;
	};

	for (const event of startupObject.events) {
		for (const reaction of event.reactions.values()) {
			const path = visit(reaction.commands, new Set());
			if (path) return path;
		}
	}
	return null;
}

type Props = {
	setIsOpen: (b: boolean) => void;
	initialTabIndex?: number;
	model: Model.Map;
	onAccept: (previousModel: Model.Map, increaseLeft: number, increaseTop: number) => Promise<void>;
	onReject?: () => void | Promise<void>;
	onNameChange?: (name: string) => void;
	isNew?: boolean;
};

function DialogMapProperties({
	setIsOpen,
	model,
	onAccept,
	onReject,
	onNameChange,
	isNew = false,
	initialTabIndex = 0,
}: Props) {
	const { t } = useTranslation();

	const playMusicSelectorRef = useRef<PlaySongSelectorRef>(null);
	const playBackgroundSoundSelectorRef = useRef<PlaySongSelectorRef>(null);
	const panelMapObjectRef = useRef<PanelMapObjectRef>(null);

	const [focusFirst, setFocustFirst] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [isStartupReactionsTab, setIsStartupReactionsTab] = useState(false);
	const [playCommandRequest, setPlayCommandRequest] = useState<PlayCommandInfo | null>(null);
	const [simulation, setSimulation] = useState<{ session: SimulationSession; hud: SimulationHudBridge } | null>(null);
	const [preview, setPreview] = useState<{ session: SimulationSession; hud: SimulationHudBridge } | null>(null);
	const startupTabRef = useRef(false);
	const simulationRef = useRef<SimulationSession | null>(null);
	const previewRef = useRef<SimulationSession | null>(null);
	const previewTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const previewRequestRef = useRef(0);
	const [localization, setLocalization] = useState(new Model.Localization());
	const [id, setID] = useStateNumber();
	const [tilesetID, setTilesetID] = useStateNumber();
	const [length, setLength] = useStateNumber();
	const [width, setWidth] = useStateNumber();
	const [height, setHeight] = useStateNumber();
	const [depth, setDepth] = useStateNumber();
	const [increaseLeft, setIncreaseLeft] = useStateNumber();
	const [increaseTop, setIncreaseTop] = useStateNumber();
	const [cameraPropertiesID] = useStateDynamicValue();
	const [isSunlight, setIsSunlight] = useStateBool();
	const [sunlightLight] = useState(() => Model.Map.createSunlightLight());
	const [isAmbientLight, setIsAmbientLight] = useStateBool();
	const [ambientLight] = useState(() => Model.Map.createAmbientLight());
	const [ambientLightCustomized, setAmbientLightCustomized] = useState(false);
	const [isAmbientLightDialogOpen, setIsAmbientLightDialogOpen] = useState(false);
	const [sunlightX, setSunlightX] = useState(-10);
	const [sunlightY, setSunlightY] = useState(17);
	const [sunlightYPlus, setSunlightYPlus] = useState(Project.SQUARE_SIZE / 2);
	const [sunlightZ, setSunlightZ] = useState(10);
	const [isSunlightDialogOpen, setIsSunlightDialogOpen] = useState(false);
	const sunlightDialogInitialColor = useRef('');
	const sunlightDialogLastColor = useRef('');
	const sunlightDialogAmbient = useRef<Model.MapObjectLight | null>(null);
	const sunlightDialogAmbientCustomized = useRef(false);
	const sunlightDialogColorChanged = useRef(false);
	const [objectLightsShadows, setObjectLightsShadows] = useStateBool();
	const [isFog, setIsFog] = useStateBool();
	const [fogColorID] = useStateDynamicValue();
	const [fogIntensity] = useStateDynamicValue();
	const [screenToneRed] = useStateDynamicValue();
	const [screenToneGreen] = useStateDynamicValue();
	const [screenToneBlue] = useStateDynamicValue();
	const [screenToneGrey] = useStateDynamicValue();
	const [screenToneLegacy, setScreenToneLegacy] = useStateBool();
	const [isScreenToneLegacyVisible, setIsScreenToneLegacyVisible] = useStateBool();
	const [skySelection, setSkySelection] = useStateNumber();
	const [skyColorID] = useStateDynamicValue();
	const [skyImageID, setSkyImageID] = useStateNumber();
	const [skyboxID] = useStateDynamicValue();
	const [skyIgnoreLights, setSkyIgnoreLights] = useStateBool();
	const [startupObject] = useState(new Model.CommonObject());
	const [randomBattleMapID] = useStateDynamicValue();
	const [randomBattles, setRandomBattles] = useState<Node[]>([]);
	const [randomBattleNumberStep] = useStateDynamicValue();
	const [randomBattleVariance] = useStateDynamicValue();

	const dispatch = useDispatch();
	const livePreview = useSelector((state: RootState) => state.settings.livePreview);
	const previewedRef = useRef(false);
	const readyRef = useRef(false);
	const previewBoxRafRef = useRef<number | null>(null);
	const readyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const getPreviewScene = (): Scene.Map | null => {
		const current = Scene.Map.current;
		return current && current.id === model.id ? current : null;
	};

	const previewCamera = () => {
		const scene = getPreviewScene();
		if (!scene || !readyRef.current) {
			return;
		}
		previewedRef.current = true;
		scene.applyCameraProperty(cameraPropertiesID.getFixNumberValue());
	};

	const previewSunlight = (
		value: boolean,
		position: { x?: number; y?: number; yPlus?: number; z?: number } = {},
		ambientCustomized = ambientLightCustomized,
	) => {
		const scene = getPreviewScene();
		if (!scene || !readyRef.current) {
			return;
		}
		previewedRef.current = true;
		scene.model.isSunlight = value;
		scene.model.sunlightLight.copy(sunlightLight);
		if (!ambientCustomized) {
			scene.model.ambientLightCustomized = false;
			scene.model.syncDefaultAmbientLight();
			ambientLight.copy(scene.model.ambientLight);
		} else {
			scene.model.ambientLightCustomized = true;
			scene.model.ambientLight.copy(ambientLight);
		}
		scene.model.sunlightX = position.x ?? sunlightX;
		scene.model.sunlightY = position.y ?? sunlightY;
		scene.model.sunlightYPlus = position.yPlus ?? sunlightYPlus;
		scene.model.sunlightZ = position.z ?? sunlightZ;
		scene.initializeSunLight();
		scene.camera.update(scene);
	};

	const sunlightColorSignature = () => JSON.stringify([sunlightLight.color.kind, sunlightLight.color.value]);

	const previewSunlightDialog = () => {
		const color = sunlightColorSignature();
		if (color !== sunlightDialogLastColor.current) {
			sunlightDialogLastColor.current = color;
			ambientLight.color.copy(sunlightLight.color);
			sunlightDialogColorChanged.current = true;
			setAmbientLightCustomized(true);
		}
		previewSunlight(isSunlight, {}, ambientLightCustomized || sunlightDialogColorChanged.current);
	};

	const restoreSunlightDialogAmbient = () => {
		if (sunlightDialogAmbient.current) {
			ambientLight.copy(sunlightDialogAmbient.current);
			setAmbientLightCustomized(sunlightDialogAmbientCustomized.current);
			sunlightDialogColorChanged.current = false;
			previewSunlight(isSunlight, {}, sunlightDialogAmbientCustomized.current);
			sunlightDialogAmbient.current = null;
		}
	};

	const previewAmbientLight = (enabled = isAmbientLight, customized = ambientLightCustomized) => {
		const scene = getPreviewScene();
		if (!scene || !readyRef.current) return;
		previewedRef.current = true;
		scene.model.isAmbientLight = enabled;
		scene.model.ambientLightCustomized = customized;
		scene.model.ambientLight.copy(ambientLight);
		scene.initializeSunLight();
		scene.camera.update(scene);
	};

	const previewSkyIgnoreLights = (value: boolean) => {
		const scene = getPreviewScene();
		if (!scene || !readyRef.current) {
			return;
		}
		previewedRef.current = true;
		scene.model.skyIgnoreLights = value;
	};

	const previewObjectLightsShadows = (value: boolean) => {
		const scene = getPreviewScene();
		if (!scene || !readyRef.current) {
			return;
		}
		previewedRef.current = true;
		scene.model.objectLightsShadows = value;
		scene.updateObjectLightsShadows();
	};

	const previewFog = (enabled?: boolean) => {
		const scene = getPreviewScene();
		if (!scene || !readyRef.current) {
			return;
		}
		previewedRef.current = true;
		if (enabled !== undefined) {
			scene.model.isFog = enabled;
		}
		scene.model.fogColorID.copy(fogColorID);
		scene.model.fogIntensity.copy(fogIntensity);
		scene.updateFog();
	};

	const previewScreenTone = (legacy = screenToneLegacy) => {
		const scene = getPreviewScene();
		if (!scene || !readyRef.current) {
			return;
		}
		previewedRef.current = true;
		scene.model.screenToneRed.copy(screenToneRed);
		scene.model.screenToneGreen.copy(screenToneGreen);
		scene.model.screenToneBlue.copy(screenToneBlue);
		scene.model.screenToneGrey.copy(screenToneGrey);
		scene.model.screenToneLegacy = legacy;
		scene.updateScreenTone();
	};

	const previewTileset = (value: number) => {
		const scene = getPreviewScene();
		if (!scene || !readyRef.current) {
			return;
		}
		previewedRef.current = true;
		scene.model.tilesetID = value;
		void scene.reloadTextures(PICTURE_KIND.TILESETS);
	};

	const previewSky = (selection: number, imageID: number) => {
		const scene = getPreviewScene();
		if (!scene || !readyRef.current) {
			return;
		}
		previewedRef.current = true;
		scene.model.isSkyColor = selection === SELECTION_SKY_TYPE.COLOR;
		scene.model.isSkyImage = selection === SELECTION_SKY_TYPE.IMAGE;
		scene.model.skyColorID.copy(skyColorID);
		scene.model.skyImageID = imageID;
		scene.model.skyboxID.copy(skyboxID);
		void scene.updateBackground();
	};

	const applyPreviewSize = (
		lengthValue: number,
		widthValue: number,
		heightValue: number,
		depthValue: number,
		leftValue: number,
		topValue: number,
	) => {
		const scene = getPreviewScene();
		if (!scene || !readyRef.current) {
			return;
		}
		previewedRef.current = true;
		scene.previewShiftX = leftValue;
		scene.previewShiftZ = topValue;
		scene.model.length = lengthValue + leftValue;
		scene.model.width = widthValue + topValue;
		scene.model.height = heightValue;
		scene.model.depth = depthValue;
		scene.previewSize();
	};

	const initialize = () => {
		setFocustFirst(true);
		setLocalization(model);
		setID(model.id);
		setTilesetID(model.tilesetID);
		setLength(model.length);
		setWidth(model.width);
		setHeight(model.height);
		setDepth(model.depth);
		setIncreaseLeft(0);
		setIncreaseTop(0);
		playMusicSelectorRef.current?.initialize(model.music);
		playBackgroundSoundSelectorRef.current?.initialize(model.backgroundSound);
		cameraPropertiesID.copy(model.cameraPropertiesID);
		setIsSunlight(model.isSunlight);
		sunlightLight.copy(model.sunlightLight);
		setIsAmbientLight(model.isAmbientLight);
		ambientLight.copy(model.ambientLight);
		setAmbientLightCustomized(model.ambientLightCustomized);
		setSunlightX(model.sunlightX);
		setSunlightY(model.sunlightY);
		setSunlightYPlus(model.sunlightYPlus);
		setSunlightZ(model.sunlightZ);
		setObjectLightsShadows(model.objectLightsShadows);
		setIsFog(model.isFog);
		fogColorID.copy(model.fogColorID);
		fogIntensity.copy(model.fogIntensity);
		screenToneRed.copy(model.screenToneRed);
		screenToneGreen.copy(model.screenToneGreen);
		screenToneBlue.copy(model.screenToneBlue);
		screenToneGrey.copy(model.screenToneGrey);
		setScreenToneLegacy(model.screenToneLegacy);
		setIsScreenToneLegacyVisible(model.screenToneLegacy);
		setSkySelection(model.getSkySelection());
		skyColorID.copy(model.skyColorID);
		setSkyImageID(model.skyImageID);
		skyboxID.copy(model.skyboxID);
		setSkyIgnoreLights(model.skyIgnoreLights);
		startupObject.copy(model.startupObject);
		randomBattleMapID.copy(model.randomBattleMapID);
		randomBattleNumberStep.copy(model.randomBattleNumberStep);
		randomBattleVariance.copy(model.randomBattleVariance);
		const battles = Node.createList(model.randomBattles);
		setRandomBattles(battles);
		RandomBattle.currentList = battles;
		const showPreviewBoxWhenReady = () => {
			const scene = getPreviewScene();
			if (scene && !scene.loading) {
				scene.showPreviewSizeBox();
				previewBoxRafRef.current = null;
				return;
			}
			previewBoxRafRef.current = requestAnimationFrame(showPreviewBoxWhenReady);
		};
		showPreviewBoxWhenReady();
		readyTimeoutRef.current = setTimeout(() => {
			readyRef.current = true;
		}, 0);
	};

	const handleAccept = async () => {
		stopPreview();
		simulationRef.current?.stop();
		simulationRef.current = null;
		setIsLoading(true);
		const previousModel = model.clone();
		model.name = localization.name;
		model.names = localization.names;
		model.id = id;
		model.tilesetID = tilesetID;
		model.length = length;
		model.width = width;
		model.height = height;
		model.depth = depth;
		playMusicSelectorRef.current?.accept(model.music);
		playBackgroundSoundSelectorRef.current?.accept(model.backgroundSound);
		model.cameraPropertiesID.copy(cameraPropertiesID);
		model.isSunlight = isSunlight;
		model.sunlightLight.copy(sunlightLight);
		model.isAmbientLight = isAmbientLight;
		model.ambientLightCustomized = ambientLightCustomized;
		model.ambientLight.copy(ambientLight);
		model.syncDefaultAmbientLight();
		model.sunlightX = sunlightX;
		model.sunlightY = sunlightY;
		model.sunlightYPlus = sunlightYPlus;
		model.sunlightZ = sunlightZ;
		model.objectLightsShadows = objectLightsShadows;
		model.isFog = isFog;
		model.fogColorID.copy(fogColorID);
		model.fogIntensity.copy(fogIntensity);
		model.screenToneRed.copy(screenToneRed);
		model.screenToneGreen.copy(screenToneGreen);
		model.screenToneBlue.copy(screenToneBlue);
		model.screenToneGrey.copy(screenToneGrey);
		model.screenToneLegacy = screenToneLegacy;
		model.isSkyColor = skySelection === SELECTION_SKY_TYPE.COLOR;
		if (model.isSkyColor) {
			model.skyColorID.copy(skyColorID);
		} else {
			model.skyColorID.updateToDefaultDatabase(Project.current!.systems.colors);
		}
		model.isSkyImage = skySelection === SELECTION_SKY_TYPE.IMAGE;
		if (model.isSkyImage) {
			model.skyImageID = skyImageID;
		} else {
			model.skyImageID = -1;
		}
		if (skySelection === SELECTION_SKY_TYPE.SKYBOX) {
			model.skyboxID.copy(skyboxID);
		} else {
			model.skyboxID.updateToDefaultDatabase(Project.current!.systems.skyboxes);
		}
		model.skyIgnoreLights = skyIgnoreLights;
		panelMapObjectRef.current?.accept();
		model.startupObject.copy(startupObject);
		const detectionCommandPath = findStartupDetectionCommand(model.startupObject);
		if (detectionCommandPath) {
			const commandPath = [
				...detectionCommandPath.map((id) => `${t('common.reaction')} ${id}`),
				t('send.event'),
			].join(' -> ');
			const mapPath = Node.getNodeByID(Project.current!.treeMaps.tree, model.id)?.getPath(false) ?? model.name;
			console.warn(t('warning.map.startup.detection.send.event', { mapPath, commandPath }));
		}
		model.randomBattleMapID.copy(randomBattleMapID);
		model.randomBattles = Node.createListFromNodes(randomBattles);
		model.randomBattleNumberStep.copy(randomBattleNumberStep);
		model.randomBattleVariance.copy(randomBattleVariance);
		getPreviewScene()?.clearPreviewSize();
		await onAccept(previousModel, increaseLeft, increaseTop);
		setIsLoading(false);
		setIsOpen(false);
	};

	const handleReject = () => {
		stopPreview();
		simulationRef.current?.stop();
		simulationRef.current = null;
		getPreviewScene()?.clearPreviewSize();
		if (onReject) {
			void onReject();
		} else if (previewedRef.current) {
			dispatch(setNeedsReloadMap());
		}
		setIsOpen(false);
	};

	useLayoutEffect(() => {
		Scene.Map.previewOnly = true;
		initialize();
		return () => {
			Scene.Map.previewOnly = false;
			previewRequestRef.current++;
			if (previewTimeoutRef.current !== null) clearTimeout(previewTimeoutRef.current);
			previewRef.current?.stop();
			simulationRef.current?.stop();
			dispatch(setMapStartupReactionsOpen(false));
			if (previewBoxRafRef.current !== null) {
				cancelAnimationFrame(previewBoxRafRef.current);
			}
			if (readyTimeoutRef.current !== null) {
				clearTimeout(readyTimeoutRef.current);
			}
		};
	}, []);

	useLayoutEffect(() => {
		dispatch(setMapStartupReactionsOpen(isStartupReactionsTab && simulation === null));
		const dialog = document.querySelector('.dialogMapProperties') as HTMLElement | null;
		if (dialog) {
			const rect = dialog.getBoundingClientRect();
			dialog.style.left = `${Math.max(0, window.innerWidth - 10 - rect.width)}px`;
			dialog.style.top =
				isStartupReactionsTab && window.innerWidth <= 1000
					? '0px'
					: `${Math.max(0, (window.innerHeight - rect.height) / 2)}px`;
		}
	}, [isStartupReactionsTab, simulation]);

	useEffect(() => {
		if (!livePreview) stopPreview();
	}, [livePreview]);

	const handleStartupTabChanged = (index: number) => {
		const selected = index === 1;
		startupTabRef.current = selected;
		if (!selected) {
			stopPreview();
			simulationRef.current?.stop();
			simulationRef.current = null;
			setSimulation(null);
			setPlayCommandRequest(null);
		}
		setIsStartupReactionsTab(selected);
	};

	const getTestConfig = async () => {
		const tests = new Data.ObjectCommandTests();
		await tests.load();
		const configs = tests.configs ?? [];
		if (configs.length === 0) {
			const config = new Model.ObjectCommandTestConfig();
			config.applyDefault();
			return config;
		}
		const index = Math.max(
			0,
			Math.min(Project.current!.settings.lastTabIndexObjectCommandTest, configs.length - 1),
		);
		return configs[index];
	};

	const startSimulation = async (info: PlayCommandInfo) => {
		stopPreview();
		const config = await getTestConfig();
		const { SimulationHudBridge, SimulationSession } = await import('../../../core/simulation');
		const map = getPreviewScene();
		if (!startupTabRef.current || !map) {
			return;
		}
		const hud = new SimulationHudBridge();
		simulationRef.current?.stop();
		const session = SimulationSession.start({
			map,
			position: isNew ? new Position() : map.cursor.position.clone(),
			object: panelMapObjectRef.current!.getEditedObject(),
			reaction: info.reaction,
			stateID: info.stateID,
			targetNode: info.node,
			config,
			hud,
		});
		simulationRef.current = session;
		setSimulation({ session, hud });
	};

	const handlePlayCommand = (info: PlayCommandInfo) => {
		if (info.openOptions) {
			setPlayCommandRequest(info);
		} else {
			void startSimulation(info);
		}
	};

	const handleStopSimulation = () => {
		simulationRef.current?.stop();
		simulationRef.current = null;
		setSimulation(null);
	};

	const cancelPendingPreview = () => {
		previewRequestRef.current++;
		if (previewTimeoutRef.current !== null) {
			clearTimeout(previewTimeoutRef.current);
			previewTimeoutRef.current = null;
		}
	};

	const stopPreview = () => {
		cancelPendingPreview();
		previewRef.current?.stop();
		previewRef.current = null;
		setPreview(null);
	};

	const startCommandPreview = async (info: PlayCommandInfo, overrideCommand?: Model.MapObjectCommand) => {
		const request = previewRequestRef.current;
		const config = await getTestConfig();
		const map = getPreviewScene();
		if (
			request !== previewRequestRef.current ||
			!startupTabRef.current ||
			!map ||
			simulationRef.current ||
			!EngineSettings.current?.livePreview
		)
			return;
		const { SimulationHudBridge, SimulationSession } = await import('../../../core/simulation');
		if (
			request !== previewRequestRef.current ||
			!startupTabRef.current ||
			getPreviewScene() !== map ||
			simulationRef.current
		)
			return;
		const hud = new SimulationHudBridge();
		const session = SimulationSession.start({
			map,
			position: isNew ? new Position() : map.cursor.position.clone(),
			object: panelMapObjectRef.current!.getEditedObject(),
			reaction: info.reaction,
			stateID: info.stateID,
			targetNode: info.node,
			config,
			hud,
			singleCommand: true,
			overrideCommand,
			insertNewCommand: info.isNewCommand,
		});
		session.update(0);
		previewRef.current = session;
		setPreview({ session, hud });
	};

	const handleSelectCommand = (info: PlayCommandInfo | null) => {
		cancelPendingPreview();
		if (livePreview && info) {
			void startCommandPreview(info);
		} else {
			stopPreview();
		}
	};

	const handleLivePreviewCommand = (info: PlayCommandInfo, command: Model.MapObjectCommand | null) => {
		cancelPendingPreview();
		if (livePreview && command) {
			previewTimeoutRef.current = setTimeout(() => void startCommandPreview(info, command), 120);
		} else {
			stopPreview();
		}
	};

	const getMapSettingsContent = () => (
		<Flex key={0} column spacedLarge>
			<Form>
				<Label>{t('name')}</Label>
				<Value>
					<Flex spacedLarge centerV>
						<InputLocalization
							localization={model}
							focusFirst={focusFirst}
							setFocustFirst={setFocustFirst}
							onUpdate={() => onNameChange?.(model.name)}
						/>
						<div>ID: {Utils.formatNumberID(id)}</div>
					</Flex>
				</Value>
				<Label>{t('tileset')}</Label>
				<Value>
					<Dropdown
						selectedID={tilesetID}
						onChange={(value: number) => {
							setTilesetID(value);
							previewTileset(value);
						}}
						options={Project.current!.tilesets.list}
						displayIDs
					/>
				</Value>
			</Form>
			<Groupbox title={t('size')}>
				<Flex one spacedLarge wrap>
					<Flex column spaced>
						{t('length')}:
						<InputNumber
							value={length}
							onChange={(value: number) => {
								setLength(value);
								applyPreviewSize(value, width, height, depth, increaseLeft, increaseTop);
							}}
							min={1}
						/>
					</Flex>
					<Flex column spaced>
						{t('width')}:
						<InputNumber
							value={width}
							onChange={(value: number) => {
								setWidth(value);
								applyPreviewSize(length, value, height, depth, increaseLeft, increaseTop);
							}}
							min={1}
						/>
					</Flex>
					<Flex column spaced>
						{t('height')}:
						<InputNumber
							value={height}
							onChange={(value: number) => {
								setHeight(value);
								applyPreviewSize(length, width, value, depth, increaseLeft, increaseTop);
							}}
							min={1}
						/>
					</Flex>
					<Flex column spaced>
						{t('depth')}:
						<InputNumber
							value={depth}
							onChange={(value: number) => {
								setDepth(value);
								applyPreviewSize(length, width, height, value, increaseLeft, increaseTop);
							}}
							min={0}
						/>
					</Flex>
				</Flex>
			</Groupbox>
			{!isNew && (
				<Groupbox title={t('increase.left.top.of.map')}>
					<Flex one spacedLarge wrap>
						<Flex column spaced>
							{t('left')}:
							<InputNumber
								value={increaseLeft}
								onChange={(value: number) => {
									setIncreaseLeft(value);
									applyPreviewSize(length, width, height, depth, value, increaseTop);
								}}
							/>
						</Flex>
						<Flex column spaced>
							{t('top')}:
							<InputNumber
								value={increaseTop}
								onChange={(value: number) => {
									setIncreaseTop(value);
									applyPreviewSize(length, width, height, depth, increaseLeft, value);
								}}
							/>
						</Flex>
					</Flex>
				</Groupbox>
			)}
			<Groupbox title={t('music')}>
				<PlaySongSelector songKind={SONG_KIND.MUSIC} ref={playMusicSelectorRef} showKeepCurrent />
			</Groupbox>
			<Groupbox title={t('background.sound')}>
				<PlaySongSelector
					songKind={SONG_KIND.BACKGROUND_SOUND}
					ref={playBackgroundSoundSelectorRef}
					showKeepCurrent
				/>
			</Groupbox>
			<Flex spaced>
				<div>{t('camera.properties.id')}:</div>
				<DynamicValueSelector
					value={cameraPropertiesID}
					optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.DATABASE}
					databaseOptions={Project.current!.systems.cameraProperties}
					onChangeKind={previewCamera}
					onChangeValue={previewCamera}
				/>
			</Flex>
			<Groupbox title={t('sun.light')}>
				<Flex column spaced>
					<Flex spaced centerV>
						<Checkbox
							isChecked={isSunlight}
							onChange={(value: boolean) => {
								setIsSunlight(value);
								previewSunlight(value);
							}}
						>
							{t('sun.light')}
						</Checkbox>
						<Button
							disabled={!isSunlight}
							onClick={() => {
								const color = sunlightColorSignature();
								sunlightDialogInitialColor.current = color;
								sunlightDialogLastColor.current = color;
								sunlightDialogAmbient.current = ambientLight.clone();
								sunlightDialogAmbientCustomized.current = ambientLightCustomized;
								sunlightDialogColorChanged.current = false;
								setIsSunlightDialogOpen(true);
							}}
						>
							{t('edit')}...
						</Button>
					</Flex>
					<Flex spaced wrap>
						{(['X', 'Y', 'Y+', 'Z'] as const).map((label, index) => {
							const values = [sunlightX, sunlightY, sunlightYPlus, sunlightZ];
							const setters = [setSunlightX, setSunlightY, setSunlightYPlus, setSunlightZ];
							const keys = ['x', 'y', 'yPlus', 'z'] as const;
							return (
								<Flex key={label} column spaced>
									{label}:
									<InputNumber
										value={values[index]}
										disabled={!isSunlight}
										onChange={(value) => {
											setters[index](value);
											previewSunlight(isSunlight, { [keys[index]]: value });
										}}
									/>
								</Flex>
							);
						})}
					</Flex>
				</Flex>
			</Groupbox>
			<Groupbox title={t('ambient.light')}>
				<Flex spaced centerV>
					<Checkbox
						isChecked={isAmbientLight}
						onChange={(value: boolean) => {
							setIsAmbientLight(value);
							previewAmbientLight(value);
						}}
					>
						{t('ambient.light')}
					</Checkbox>
					<Button disabled={!isAmbientLight} onClick={() => setIsAmbientLightDialogOpen(true)}>
						{t('edit')}...
					</Button>
				</Flex>
			</Groupbox>
			<Checkbox
				isChecked={objectLightsShadows}
				onChange={(value: boolean) => {
					setObjectLightsShadows(value);
					previewObjectLightsShadows(value);
				}}
			>
				{t('object.lights.shadows')}
			</Checkbox>
			<Groupbox title={t('fog')}>
				<Flex column spaced fillWidth>
					<Checkbox
						isChecked={isFog}
						onChange={(value: boolean) => {
							setIsFog(value);
							previewFog(value);
						}}
					>
						{t('enable.fog')}
					</Checkbox>
					<Form>
						<Label>{t('intensity')}</Label>
						<Value>
							<SliderDynamic
								dynamic={fogIntensity}
								min={0}
								max={1}
								step={0.01}
								decimals
								disabled={!isFog}
								onChange={() => previewFog()}
							/>
						</Value>
						<Label>{t('color.id')}</Label>
						<Value>
							<DynamicValueSelector
								value={fogColorID}
								optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.DATABASE}
								databaseOptions={Project.current!.systems.colors}
								disabled={!isFog}
								onChangeKind={() => previewFog()}
								onChangeValue={() => previewFog()}
							/>
						</Value>
					</Form>
				</Flex>
			</Groupbox>
			<Groupbox title={t('screen.tone')}>
				<Form>
					<Label>{t('red')}</Label>
					<Value>
						<SliderDynamic
							dynamic={screenToneRed}
							min={Model.Map.SCREEN_TONE_COLOR_MIN}
							max={Model.Map.SCREEN_TONE_COLOR_MAX}
							onChange={previewScreenTone}
						/>
					</Value>
					<Label>{t('green')}</Label>
					<Value>
						<SliderDynamic
							dynamic={screenToneGreen}
							min={Model.Map.SCREEN_TONE_COLOR_MIN}
							max={Model.Map.SCREEN_TONE_COLOR_MAX}
							onChange={previewScreenTone}
						/>
					</Value>
					<Label>{t('blue')}</Label>
					<Value>
						<SliderDynamic
							dynamic={screenToneBlue}
							min={Model.Map.SCREEN_TONE_COLOR_MIN}
							max={Model.Map.SCREEN_TONE_COLOR_MAX}
							onChange={previewScreenTone}
						/>
					</Value>
					<Label>{t('grey')}</Label>
					<Value>
						<SliderDynamic
							dynamic={screenToneGrey}
							min={Model.Map.SCREEN_TONE_GREY_MIN}
							max={Model.Map.SCREEN_TONE_GREY_MAX}
							onChange={previewScreenTone}
						/>
					</Value>
				</Form>
				{isScreenToneLegacyVisible && (
					<Flex spaced centerV>
						<Checkbox
							isChecked={screenToneLegacy}
							onChange={(value) => {
								setScreenToneLegacy(value);
								previewScreenTone(value);
							}}
						>
							{t('screen.tone.legacy')}
						</Checkbox>
						<TooltipInformation text={t('tooltip.screen.tone.legacy')} />
					</Flex>
				)}
			</Groupbox>
			<Groupbox title={t('sky')}>
				<Flex column spaced fillWidth>
					<RadioGroup
						selected={skySelection}
						onChange={(value: number) => {
							setSkySelection(value);
							previewSky(value, skyImageID);
						}}
					>
						<Form>
							<Label>
								<RadioButton value={SELECTION_SKY_TYPE.COLOR}>{t('color.id')}</RadioButton>
							</Label>
							<Value>
								<DynamicValueSelector
									value={skyColorID}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.DATABASE}
									databaseOptions={Project.current!.systems.colors}
									disabled={skySelection !== SELECTION_SKY_TYPE.COLOR}
									onChangeKind={() => previewSky(skySelection, skyImageID)}
									onChangeValue={() => previewSky(skySelection, skyImageID)}
								/>
							</Value>
							<Label>
								<RadioButton value={SELECTION_SKY_TYPE.IMAGE}>{t('picture')}</RadioButton>
							</Label>
							<Value>
								<AssetSelector
									selectionType={ASSET_SELECTOR_TYPE.PICTURES}
									kind={PICTURE_KIND.PICTURES}
									selectedID={skyImageID}
									onChange={(value: number) => {
										setSkyImageID(value);
										previewSky(skySelection, value);
									}}
									disabled={skySelection !== SELECTION_SKY_TYPE.IMAGE}
								/>
							</Value>
							<Label>
								<RadioButton value={SELECTION_SKY_TYPE.SKYBOX}>{t('skybox.id')}</RadioButton>
							</Label>
							<Value>
								<DynamicValueSelector
									value={skyboxID}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.DATABASE}
									databaseOptions={Project.current!.systems.skyboxes}
									disabled={skySelection !== SELECTION_SKY_TYPE.SKYBOX}
									onChangeKind={() => previewSky(skySelection, skyImageID)}
									onChangeValue={() => previewSky(skySelection, skyImageID)}
								/>
							</Value>
						</Form>
					</RadioGroup>
					<Checkbox
						isChecked={skyIgnoreLights}
						onChange={(value: boolean) => {
							setSkyIgnoreLights(value);
							previewSkyIgnoreLights(value);
						}}
					>
						{t('sky.ignore.lights')}
					</Checkbox>
				</Flex>
			</Groupbox>
		</Flex>
	);

	const getMapStartupReactionsContent = () => (
		<PanelMapObject
			key={1}
			object={startupObject}
			ref={panelMapObjectRef}
			onPlayCommand={handlePlayCommand}
			onSelectCommand={handleSelectCommand}
			onLivePreviewCommand={handleLivePreviewCommand}
			hideNameID
			hideStateValues
			saveOnDestruction
		/>
	);

	const getBattlesContent = () => (
		<Flex key={2} column spacedLarge fillHeight>
			<Flex spaced>
				<div>{t('battle.map.id')}:</div>
				<DynamicValueSelector
					value={randomBattleMapID}
					optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.DATABASE}
					databaseOptions={Project.current!.battleSystem.battleMaps}
				/>
			</Flex>
			<Flex one fillWidth>
				<Groupbox title={t('random.battles')} fillWidth>
					<Flex column spaced fillHeight>
						<Tree
							constructorType={RandomBattle}
							list={randomBattles}
							canBeEmpty
							cannotUpdateListSize
							byIndex
						/>
						<Form>
							<Label>{t('number.of.steps.after.next.battle')}</Label>
							<Value>
								<DynamicValueSelector
									value={randomBattleNumberStep}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER}
								/>
							</Value>
							<Label>{`${t('variance')} (%)`}</Label>
							<Value>
								<DynamicValueSelector
									value={randomBattleVariance}
									optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER}
								/>
							</Value>
						</Form>
					</Flex>
				</Groupbox>
			</Flex>
		</Flex>
	);

	return (
		<>
			<Dialog
				title={`${t('edit.map.properties')}...`}
				isOpen
				className={`dialogMapProperties${isStartupReactionsTab ? ' dialogMapPropertiesStartup' : ''}`}
				movable={!isStartupReactionsTab}
				isLoading={isLoading}
				footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
				onClose={handleReject}
				initialWidth={isStartupReactionsTab ? (window.innerWidth <= 1000 ? '100%' : '66.6667%') : '600px'}
				initialHeight={isStartupReactionsTab ? (window.innerWidth <= 1000 ? '66.6667vh' : '100%') : '650px'}
				rememberSpacePercentage={isStartupReactionsTab}
				getSpacePercentage={getSimulationDialogSpacePercent}
				onSpacePercentageChange={saveSimulationDialogSpacePercent}
				initialPlacement={isStartupReactionsTab && window.innerWidth <= 1000 ? 'top' : 'right'}
				allowMapInteraction
			>
				<Flex one fillWidth fillHeight spacedLarge columnMobile>
					<Tab
						defaultIndex={initialTabIndex}
						titles={[
							Model.Base.create(1, t('settings')),
							Model.Base.create(2, t('map.startup.reactions')),
							Model.Base.create(3, t('battles')),
						]}
						contents={[getMapSettingsContent(), getMapStartupReactionsContent(), getBattlesContent()]}
						onCurrentIndexChanged={handleStartupTabChanged}
						padding
						hideScroll
						lazyLoadingContent
					/>
				</Flex>
			</Dialog>
			{isSunlightDialogOpen && (
				<DialogMapObjectLight
					model={sunlightLight}
					sunlight
					setIsOpen={setIsSunlightDialogOpen}
					onAccept={() => {
						previewSunlightDialog();
						if (sunlightColorSignature() === sunlightDialogInitialColor.current) {
							restoreSunlightDialogAmbient();
						} else {
							sunlightDialogAmbient.current = null;
						}
					}}
					onModelLivePreview={(light) => {
						if (light) previewSunlightDialog();
					}}
					onReject={restoreSunlightDialogAmbient}
				/>
			)}
			{isAmbientLightDialogOpen && (
				<DialogMapObjectLight
					model={ambientLight}
					ambient
					setIsOpen={setIsAmbientLightDialogOpen}
					onAccept={() => {
						setAmbientLightCustomized(true);
						previewAmbientLight(isAmbientLight, true);
					}}
					onModelLivePreview={() => previewAmbientLight(isAmbientLight, true)}
					onReject={() => previewAmbientLight()}
				/>
			)}
			{playCommandRequest && (
				<Suspense fallback={null}>
					<DialogObjectCommandTest
						setIsOpen={(open) => {
							if (!open) setPlayCommandRequest(null);
						}}
						onAccept={() => {
							const request = playCommandRequest;
							setPlayCommandRequest(null);
							void startSimulation(request);
						}}
					/>
				</Suspense>
			)}
			{(simulation || preview) &&
				document.getElementById('canvas-map-editor')?.parentElement &&
				createPortal(
					<Suspense fallback={null}>
						<ObjectCommandTestOverlay
							session={(simulation || preview)!.session}
							hud={(simulation || preview)!.hud}
							onStop={simulation ? handleStopSimulation : stopPreview}
							preview={!simulation}
						/>
					</Suspense>,
					document.getElementById('canvas-map-editor')!.parentElement!,
				)}
		</>
	);
}

export default DialogMapProperties;
