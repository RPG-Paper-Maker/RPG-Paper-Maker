/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { ReactElement, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import {
	AiOutlineArrowDown,
	AiOutlineArrowUp,
	AiOutlineClear,
	AiOutlineFileAdd,
	AiOutlineFolder,
	AiOutlineFolderOpen,
	AiOutlineFontSize,
	AiOutlineInfoCircle,
	AiOutlinePicture,
	AiOutlineZoomIn,
	AiOutlineZoomOut,
} from 'react-icons/ai';
import { BiCube, BiExport, BiImport, BiPyramid, BiSave } from 'react-icons/bi';
import { BsBug, BsClipboardData, BsDatabase, BsMusicNote, BsPlay } from 'react-icons/bs';
import { FaArrowDown, FaArrowsAlt, FaArrowUp, FaBackward, FaPlug, FaRegKeyboard } from 'react-icons/fa';
import { FiMap } from 'react-icons/fi';
import { IoIosRedo, IoIosUndo, IoMdArrowBack } from 'react-icons/io';
import { LuFolders, LuLanguages, LuMountain, LuRocket, LuSaveAll } from 'react-icons/lu';
import { MdAutoAwesomeMosaic, MdClose, MdOutlineAddchart, MdOutlineWallpaper } from 'react-icons/md';
import { RxHamburgerMenu } from 'react-icons/rx';
import { TbNumbers } from 'react-icons/tb';
import { TfiVideoClapper } from 'react-icons/tfi';
import { VscChromeClose, VscChromeMaximize, VscChromeMinimize, VscChromeRestore } from 'react-icons/vsc';
import { useDispatch, useSelector } from 'react-redux';
import {
	BUTTON_TYPE,
	Constants,
	EXTENSION_KIND,
	IO,
	JSONType,
	KEY,
	MenuItemType,
	OS_KIND,
	Paths,
	PICTURE_KIND,
	SPECIAL_KEY,
	Utils,
} from '../common';
import {
	checkFileExists,
	cleanupTmpFiles,
	clearCorruptedFiles,
	exportFolder,
	closeGame,
	getCorruptedFiles,
	getFolders,
	loadZip,
	openGame,
	openWebsite,
	readJSON,
	removeFolder,
} from '../common/Platform';
import { TOASTER_OPTIONS } from '../common/ToasterUtils';
import { Project } from '../core/Project';

import { GiBrickWall } from 'react-icons/gi';
import { LocalFile } from '../core/LocalFile';
import { EngineSettings } from '../data/EngineSettings';
import { Data, Manager, Model, Scene } from '../Editor';
import useStateString from '../hooks/useStateString';
import { ProjectUpdater } from '../projectUpdater/ProjectUpdater';
import {
	clearProjects,
	RootState,
	setCurrentProject,
	setCurrentTreeMapTag,
	setErrorDialog,
	setLoading,
	setLoadingBar,
	setNeedsReloadMap,
	setNeedsReloadPageClearCache,
	setOpenLoading,
	setProjectMenuIndex,
	setProjects,
	setUndoRedoIndex,
	triggerAutotiles,
	triggerCollisions,
	triggerData,
	triggerDLCs,
	triggerFonts,
	triggerImportProject,
	triggerKeyboard,
	triggerLanguages,
	triggerMountains,
	triggerNewProject,
	triggerObjects3D,
	triggerOpenDialogProject,
	triggerOpenProject,
	triggerOpenProjectFolder,
	triggerPictures,
	triggerPlay,
	triggerPlugins,
	triggerSave,
	triggerSaveAll,
	triggerShapes,
	triggerSongs,
	triggerSystems,
	triggerTreeMap,
	triggerVariables,
	triggerVideos,
	triggerWalls,
} from '../store';
import '../styles/MainMenuBar.css';
import Button from './Button';
import Dialog from './dialogs/Dialog';
import DialogAbout from './dialogs/DialogAbout';
import DialogChangeLanguage from './dialogs/DialogChangeLanguage';
import DialogCollisions from './dialogs/DialogCollisions';
import DialogData from './dialogs/DialogData';
import DialogDebugOptions from './dialogs/DialogDebugOptions';
import DialogDeploy from './dialogs/DialogDeploy';
import DialogDLCs from './dialogs/DialogDLCs';
import DialogFonts from './dialogs/DialogFonts';
import DialogGeneralOptions from './dialogs/DialogGeneralOptions';
import DialogKeyboardControls from './dialogs/DialogKeyboardControls';
import DialogLanguages from './dialogs/DialogLanguages';
import DialogManageBackups from './dialogs/DialogManageBackups';
import DialogNewProject from './dialogs/DialogNewProject';
import DialogObjects3DPreview from './dialogs/DialogObjects3DPreview';
import DialogPathLocation, { LOCATION_TYPE } from './dialogs/DialogPathLocation';
import DialogPictures from './dialogs/DialogPictures';
import DialogPlugins from './dialogs/DialogPlugins';
import DialogShapes from './dialogs/DialogShapes';
import DialogSongs from './dialogs/DialogSongs';
import DialogSystems from './dialogs/DialogSystems';
import DialogVariables from './dialogs/DialogVariables';
import DialogVideos from './dialogs/DialogVideos';
import FooterCancelNoYes from './dialogs/footers/FooterCancelNoYes';
import FooterNoYes from './dialogs/footers/FooterNoYes';
import FooterOK from './dialogs/footers/FooterOK';
import Flex from './Flex';
import Menu from './Menu';
import MenuCustom from './MenuCustom';
import MenuItem from './MenuItem';
import Toolbar from './Toolbar';

const DATA_TAB_TROOPS = 3;

enum DIALOG_TYPE {
	NEW_PROJECT,
	DEPLOY,
	DATA,
	SYSTEMS,
	VARIABLES,
	COLLISIONS,
	KEYBOARD,
	LANGUAGES,
	PLUGINS,
	DLCS,
	PICTURES,
	VIDEOS,
	SONGS,
	SHAPES,
	FONTS,
	AUTOTILES,
	WALLS,
	OBJECTS_3D,
	MOUNTAINS,
	LOCATION_FOLDER_BR,
	DEBUG_OPTIONS,
	GENERAL_OPTIONS,
	CHANGE_LANGUAGE,
	ABOUT,
}

type PendingUnsavedAction = 'play' | 'deploy';

function MainMenuBar() {
	const { t } = useTranslation();

	const [dialogType, setDialogType] = useState<DIALOG_TYPE | null>(null);
	const [variableUsageSystemsTarget, setVariableUsageSystemsTarget] = useState<{
		reactionID?: number;
		modelID?: number;
		modelKind?: 'default' | 'hero';
		eventIndex?: number;
		stateID?: number;
	} | null>(null);
	const [usageTroopID, setUsageTroopID] = useState<number | undefined>(undefined);
	const [isDialogWarningProjectVersionOpen, setIsDialogWarningProjectVersionOpen] = useState(false);
	const [warningLocalPluginsMessage, setWarningLocalPluginsMessage] = useStateString();
	const [warningVersionMessage, setWarningVersionMessage] = useStateString();
	const [isWarning2011, setIsWarning2011] = useState(false);
	const [currentVersion, setCurrentVersion] = useState('');
	const [, setDisplayRefresh] = useState(0);
	const [warningImportPath, setWarningImportPath] = useState('');
	const [isDialogWarningProjectLocationExist, setIsDialogWarningProjectLocationExist] = useState(false);
	const [isDialogWarningPortalPath, setIsDialogWarningPortalPath] = useState(false);
	const [corruptedProject, setCorruptedProject] = useState<Model.ProjectPreview | null>(null);
	const [isDialogManageBackupsOpen, setIsDialogManageBackupsOpen] = useState(false);
	const [isDialogWarningClearAllCacheOpen, setIsDialogWarningClearAllCacheOpen] = useState(false);
	const [pendingUnsavedAction, setPendingUnsavedAction] = useState<PendingUnsavedAction | null>(null);
	const [isLoading, setIsLoading] = useState(false);
	const [isHamburgerOpen, setIsHamburgerOpen] = useState(false);
	const [hamburgerStates, setHamburgerStates] = useState<number[]>([]);
	const [isMaximized, setIsMaximized] = useState(true);
	const [isMac, setIsMac] = useState(false);

	const importFileInputRef = useRef<HTMLInputElement>(null);

	const dispatch = useDispatch();

	const currentTreeMapTag = useSelector((state: RootState) => state.mapEditor.currentTreeMapTag);
	const currentProject = useSelector((state: RootState) => state.projects.current);
	const triggers = useSelector((state: RootState) => state.triggers.mainBar);
	const projects = useSelector((state: RootState) => state.projects.list);
	const undoRedoIndex = useSelector((state: RootState) => state.mapEditor.undoRedo.index);
	const undoRedoLength = useSelector((state: RootState) => state.mapEditor.undoRedo.length);
	const projectMenuIndex = useSelector((state: RootState) => state.projects.menuIndex);
	const dialogsOpen = useSelector((state: RootState) => state.projects.dialogsOpen);
	useSelector((state: RootState) => state.triggers.treeMap); // Force to check can save all

	const isProjectOpened = currentProject !== null;
	const isInMap = isProjectOpened && currentTreeMapTag !== null;
	const canUndo = isInMap && undoRedoIndex > -1;
	const canRedo = isInMap && undoRedoIndex < undoRedoLength - 1;
	const canSave = isInMap && !currentTreeMapTag.saved;
	const canSaveAll = isProjectOpened && !Project.current?.treeMaps.isAllMapsSaved();

	const updateProjectMenuIndex = async (index: number) => {
		dispatch(setProjectMenuIndex(index));
		Project.current!.settings.projectMenuIndex = index;
		await Project.current!.settings.save();
	};

	const addProject = async (project: Model.ProjectPreview) => {
		let newList = projects.filter((p) => project.location !== p.location);
		newList = [project, ...newList];
		dispatch(setProjects(newList));
		EngineSettings.current.recentProjects = newList;
		await EngineSettings.current.save();
	};

	const handleSetIsDialogOpen = (b: boolean) => {
		if (!b) {
			setDialogType(null);
			setVariableUsageSystemsTarget(null);
			setUsageTroopID(undefined);
		}
	};

	useEffect(() => {
		const handleNavigate = (event: Event) => {
			setVariableUsageSystemsTarget(
				(
					event as CustomEvent<{
						reactionID?: number;
						modelID?: number;
						modelKind?: 'default' | 'hero';
						eventIndex?: number;
						stateID?: number;
					}>
				).detail,
			);
			setDialogType(DIALOG_TYPE.SYSTEMS);
		};
		window.addEventListener('variable-usage-systems', handleNavigate);
		return () => window.removeEventListener('variable-usage-systems', handleNavigate);
	}, []);

	useEffect(() => {
		const handleNavigate = (event: Event) => {
			Project.current!.settings.lastTabIndexData = DATA_TAB_TROOPS;
			setUsageTroopID((event as CustomEvent<number>).detail);
			setDialogType(DIALOG_TYPE.DATA);
		};
		window.addEventListener('variable-usage-troop', handleNavigate);
		return () => window.removeEventListener('variable-usage-troop', handleNavigate);
	}, []);

	const handleNewProject = async () => {
		setDialogType(DIALOG_TYPE.NEW_PROJECT);
	};

	const handleAcceptNewProject = async (project: Model.ProjectPreview) => {
		await handleOpenProject(project);
	};

	const handleOpenDialogProject = async () => {
		if (Constants.IS_DESKTOP) {
			const filesPath = await IO.openFileDialog({
				defaultPath: Paths.getRPMGamesFolder(),
				extensions: [[EXTENSION_KIND.RPMG, EXTENSION_KIND.RPM]],
			});
			if (filesPath) {
				const filePath = Paths.normalize(filesPath[0]);
				const folders = filePath.split('/');
				folders.pop();
				const folderPath = folders.join('/');
				await handleOpenProjectFolderPath(folderPath);
			}
		}
	};

	const handleOpenProjectFolderPath = async (folderPath: string) => {
		await handleOpenProject(
			Model.ProjectPreview.create(await Data.System.getProjectName(folderPath), Paths.normalize(folderPath)),
		);
	};

	const handleOpenProject = async (project: Model.ProjectPreview, addExtraVersion?: string) => {
		if (Constants.IS_DESKTOP && /\/run\/user\/\d+\/doc\//.test(Paths.normalize(project.location))) {
			setIsDialogWarningPortalPath(true);
			return;
		}
		dispatch(setLoading(true));
		dispatch(setOpenLoading(true));
		await handleCloseProject();
		try {
			if (await checkFileExists(project.location)) {
				await cleanupTmpFiles(project.location);
				clearCorruptedFiles();
				Project.current = new Project(project.location);
				let json = await readJSON(Paths.join(project.location, Paths.FILE_SYSTEM));
				if (json) {
					const name = ((json.pn as JSONType)?.names as JSONType)?.['1'];
					if (name !== undefined) {
						project.name = name as string;
					}
				}
				if (!Constants.IS_DESKTOP && addExtraVersion) {
					await addProject(
						Model.ProjectPreview.create(
							`${project.name}_${addExtraVersion}`,
							`${project.location}_${addExtraVersion}`,
						),
					);
				}
				await addProject(project);
				json = await readJSON(Paths.join(project.location, Paths.FILE_SETTINGS));
				if (getCorruptedFiles().length === 0) {
					let version = (json?.pv as string) ?? '';
					if (version !== Project.VERSION) {
						if (!version) {
							version = '2.0.11';
							if (Constants.IS_DESKTOP) {
								const fileVersion = await IO.readFile(Paths.join(project.location, 'game.rpm'));
								if (fileVersion !== '2.0.11') {
									setWarningVersionMessage(
										t('warning.project.2.0.11.version', { version: fileVersion }),
									);
									setIsWarning2011(true);
									setIsDialogWarningProjectVersionOpen(true);
									Project.current = null;
									return;
								}
							}
						}
						if (version.startsWith('proto')) {
							setWarningVersionMessage(t('warning.project.version'));
							setIsDialogWarningProjectVersionOpen(true);
							Project.current = null;
							return;
						} else if (!ProjectUpdater.checkVersion(version, Project.VERSION)) {
							setWarningVersionMessage(
								`${t('version.pb.1')} ${version} ${t('version.pb.2')} ${Project.VERSION}`,
							);
							setIsDialogWarningProjectVersionOpen(true);
							Project.current = null;
							return;
						} else if (ProjectUpdater.isIncompatibleVersion(version)) {
							setCurrentVersion(version);
							return;
						}
					}
					await Project.current.load();
					if (Project.current.settings.projectVersion !== Project.VERSION) {
						Project.current.settings.projectVersion = Project.VERSION;
						await Project.current.settings.save();
					}
					if (Constants.IS_DESKTOP) {
						if (!(await IO.checkFileExists(Project.current.systems.PATH_BR))) {
							const newBRPath = Paths.join(Paths.DIST, Paths.BR);
							Project.current.systems.PATH_BR = newBRPath;
							await Project.current.systems.save();
						}
						const newDLCsPath = Paths.join(window.env.appPath, Paths.DLCS);
						if (Project.current.systems.PATH_DLCS !== newDLCsPath) {
							Project.current.systems.PATH_DLCS = newDLCsPath;
							await Project.current.systems.save();
						}
					}
					const newName = Project.current.systems.projectName?.getName();
					if (newName && project.name !== newName) {
						project.name = newName;
						await addProject(project);
					}
					await Project.current.systems.saveStyleCSS();
				}
			} else {
				setIsDialogWarningProjectLocationExist(true);
			}
		} catch (e) {
			console.error(e);
		} finally {
			const corrupted = getCorruptedFiles();
			if (corrupted.length > 0) {
				Project.current = null;
				setIsDialogWarningProjectVersionOpen(false);
				setIsWarning2011(false);
				setCurrentVersion('');
				setCorruptedProject(project);
			} else if (Project.current && Project.current.loaded) {
				void Project.current.addBackups();
				dispatch(setCurrentProject(project));
			}
			dispatch(setOpenLoading(false));
			dispatch(setLoading(false));
		}
	};

	const handleCleanRecentProjects = async () => {
		EngineSettings.current.recentProjects = [];
		await EngineSettings.current.save();
		dispatch(setProjects([]));
	};

	const handleOpenProjectFolder = async () => {
		await IO.openFolder(Project.current!.location);
	};

	const handleOpenBRFolder = async () => {
		await IO.openFolder(Project.current!.systems.PATH_BR);
	};

	const handleCloseWarningProjectLocationExist = () => {
		setIsDialogWarningProjectLocationExist(false);
	};

	const handleCloseWarningPortalPath = () => {
		setIsDialogWarningPortalPath(false);
	};

	const handleCloseWarningProjectVersionOpen = () => {
		setIsDialogWarningProjectVersionOpen(false);
		setIsWarning2011(false);
	};

	const handleAcceptCorruptedFiles = () => {
		setIsDialogManageBackupsOpen(true);
	};

	const handleCloseManageBackups = (b: boolean) => {
		setIsDialogManageBackupsOpen(b);
		if (!b) {
			setCorruptedProject(null);
		}
	};

	const handleAcceptUpdateProjectVersion = async () => {
		const version = currentVersion;
		setCurrentVersion('');
		dispatch(setLoading(true));
		try {
			const warning = await ProjectUpdater.update(version, updateLoadingBar);
			dispatch(setLoadingBar(null));
			if (warning) {
				dispatch(setLoading(false));
				setWarningLocalPluginsMessage(t('warning.local.plugins.update', { plugins: warning }));
			} else {
				await handleOpenProject(
					Model.ProjectPreview.create('Unkown', Project.current!.location),
					currentVersion,
				);
			}
		} catch (error) {
			Project.current = null;
			dispatch(setLoadingBar(null));
			dispatch(setLoading(false));
			console.error(error);
		}
	};

	const handleCloseWarningLocalPluginsMessage = async () => {
		setWarningLocalPluginsMessage('');
		await handleOpenProject(Model.ProjectPreview.create('Unkown', Project.current!.location), currentVersion);
	};

	const handleRejectUpdateProjectVersion = () => {
		Project.current = null;
		setCurrentVersion('');
	};

	const handleSave = async () => {
		if (currentTreeMapTag) {
			await currentTreeMapTag.saveFiles();
			await Project.current?.treeMaps.save();
			dispatch(triggerTreeMap());
		}
	};

	const handleSaveAll = async () => {
		if (Project.current) {
			await Project.current?.treeMaps.saveAllTags();
			dispatch(triggerTreeMap());
		}
	};

	const handleBackSaveProject = async () => {
		if (Project.current) {
			await Project.current?.treeMaps.backSaveAllTags();
			dispatch(triggerTreeMap());
			dispatch(setNeedsReloadMap());
		}
	};

	const handleDeploy = async () => {
		if (canSaveAll) {
			setPendingUnsavedAction('deploy');
		} else {
			setDialogType(DIALOG_TYPE.DEPLOY);
		}
	};

	const handleImport = async () => {
		importFileInputRef.current?.click();
	};

	const resetImportFileInput = () => {
		if (importFileInputRef.current) {
			importFileInputRef.current.value = '';
		}
	};

	const handleInvalidImportZip = async (path?: string) => {
		if (path && (await checkFileExists(path))) {
			await removeFolder(path);
		}
		toast.warn(
			t('warning.import.invalid.zip', {
				defaultValue:
					'This project archive could not be read. Please choose a valid, complete RPG Paper Maker ZIP export.',
			}),
			TOASTER_OPTIONS,
		);
		resetImportFileInput();
	};

	const updateLoadingBar = (current: number, total: number, label = '', extra = 0) => {
		const stepSize = 100 / total;
		const baseProgress = (current / total) * 100;
		const extraProgress = (extra / 100) * stepSize;
		dispatch(setLoadingBar({ percent: Math.floor(baseProgress + extraProgress), label }));
	};

	const handleImportFileChange = async () => {
		if (!importFileInputRef.current) {
			return;
		}
		const file = Array.from(importFileInputRef.current.files || [])[0];
		if (!file) {
			return;
		}
		const folderName = Utils.formatProjectFolderName(file.name.substring(0, file.name.length - 4));
		const projectsFolders = await getFolders(Paths.getRPMGamesFolder());
		if (projectsFolders.includes(folderName)) {
			setWarningImportPath(Paths.join(Paths.getRPMGamesFolder(), folderName));
		} else {
			dispatch(setLoading(true));
			dispatch(setLoadingBar({ percent: 0, label: '' }));
			const path = Paths.join(Paths.getRPMGamesFolder(), folderName);
			try {
				try {
					await loadZip(file, path, updateLoadingBar);
				} catch {
					await handleInvalidImportZip(path);
					return;
				}
				resetImportFileInput();
				dispatch(setLoadingBar({ percent: 100, label: '' }));
				const project = Model.ProjectPreview.create(await Data.System.getProjectName(path), path);
				await handleOpenProject(project);
			} finally {
				dispatch(setLoading(false));
				dispatch(setLoadingBar(null));
			}
		}
	};

	const handleAcceptImport = async () => {
		if (!importFileInputRef.current) {
			return;
		}
		setWarningImportPath('');
		const file = Array.from(importFileInputRef.current.files || [])[0];
		if (!file) {
			return;
		}
		const folderName = Utils.formatProjectFolderName(file.name.substring(0, file.name.length - 4));
		const path = Paths.join(Paths.getRPMGamesFolder(), folderName);
		dispatch(setLoading(true));
		try {
			await removeFolder(path);
			try {
				await loadZip(file, path);
			} catch {
				await handleInvalidImportZip(path);
				return;
			}
			resetImportFileInput();
			const project = Model.ProjectPreview.create(await Data.System.getProjectName(path), path);
			await handleOpenProject(project);
		} finally {
			dispatch(setLoading(false));
			dispatch(setLoadingBar(null));
		}
	};

	const handleRejectImport = async () => {
		setWarningImportPath('');
		if (importFileInputRef.current) {
			importFileInputRef.current.value = '';
		}
	};

	const handleExport = async () => {
		dispatch(setLoading(true));
		await exportFolder(currentProject!.location);
		dispatch(setLoading(false));
	};

	const handleCloseProject = async () => {
		await closeGame();
		if (Scene.Map.current) {
			Scene.Map.current.close();
			Scene.Map.current = null;
		}
		if (Manager.UndoRedo.pendingSave) {
			await Manager.UndoRedo.pendingSave;
		}
		await Project.current?.clearUndoRedo();
		Project.current?.close();
		Project.current = null;
		dispatch(setCurrentTreeMapTag(null));
		dispatch(setCurrentProject(null));
	};

	const handleClearAllCache = async () => {
		setIsDialogWarningClearAllCacheOpen(true);
	};

	const handleAcceptClearAllCache = async () => {
		setIsLoading(true);
		await handleCloseProject();
		dispatch(clearProjects());
		const all = await LocalFile.allStorage();
		for (const path of all) {
			await LocalFile.brutRemove(path);
		}
		setIsDialogWarningClearAllCacheOpen(false);
		setIsLoading(false);
		dispatch(setNeedsReloadPageClearCache());
	};

	const handleRejectClearAllCache = async () => {
		setIsDialogWarningClearAllCacheOpen(false);
	};

	const handleUndo = async () => {
		const update = await Manager.UndoRedo.undo();
		if (update) {
			dispatch(setUndoRedoIndex(undoRedoIndex - 1));
		}
	};

	const handleRedo = async () => {
		const update = await Manager.UndoRedo.redo();
		if (update) {
			dispatch(setUndoRedoIndex(undoRedoIndex + 1));
		}
	};

	const handleMoveCursorSquareUp = async () => {
		Scene.Map.current!.loading = true;
		await Scene.Map.current!.moveCursorSquareUp();
		Scene.Map.current!.loading = false;
	};

	const handleMoveCursorPixelUp = async () => {
		await Scene.Map.current!.moveCursorPixelUp();
	};

	const handleMoveCursorSquareDown = async () => {
		Scene.Map.current!.loading = true;
		await Scene.Map.current!.moveCursorSquareDown();
		Scene.Map.current!.loading = false;
	};

	const handleMoveCursorPixelDown = async () => {
		await Scene.Map.current!.moveCursorPixelDown();
	};

	const handleZoomIn = async () => {
		Scene.Map.current!.zoomIn();
	};

	const handleZoomOut = async () => {
		Scene.Map.current!.zoomOut();
	};

	const handleDataManager = async () => setDialogType(DIALOG_TYPE.DATA);

	const handleSystemsManager = async () => setDialogType(DIALOG_TYPE.SYSTEMS);

	const handleVariablesManager = async () => setDialogType(DIALOG_TYPE.VARIABLES);

	const handleCollisionsManager = async () => setDialogType(DIALOG_TYPE.COLLISIONS);

	const handleKeyboardManager = async () => setDialogType(DIALOG_TYPE.KEYBOARD);

	const handleLanguagesManager = async () => setDialogType(DIALOG_TYPE.LANGUAGES);

	const handlePluginsManager = async () => setDialogType(DIALOG_TYPE.PLUGINS);

	const handleDLCsManager = async () => setDialogType(DIALOG_TYPE.DLCS);

	const handlePicturesManager = async () => setDialogType(DIALOG_TYPE.PICTURES);

	const handleVideosManager = async () => setDialogType(DIALOG_TYPE.VIDEOS);

	const handleSongsManager = async () => setDialogType(DIALOG_TYPE.SONGS);

	const handleShapesManager = async () => setDialogType(DIALOG_TYPE.SHAPES);

	const handleFontsManager = async () => setDialogType(DIALOG_TYPE.FONTS);

	const handleAutotiles = async () => setDialogType(DIALOG_TYPE.AUTOTILES);

	const handleWalls = async () => setDialogType(DIALOG_TYPE.WALLS);

	const handleObjects3D = async () => setDialogType(DIALOG_TYPE.OBJECTS_3D);

	const handleMountains = async () => setDialogType(DIALOG_TYPE.MOUNTAINS);

	const handleSetBRPathFolder = async () => setDialogType(DIALOG_TYPE.LOCATION_FOLDER_BR);

	const handleDebugOptions = async () => setDialogType(DIALOG_TYPE.DEBUG_OPTIONS);

	const handleGeneralOptions = async () => setDialogType(DIALOG_TYPE.GENERAL_OPTIONS);

	const handleChangeLanguage = async () => setDialogType(DIALOG_TYPE.CHANGE_LANGUAGE);

	const handleChangeShowHideGrid = async () => {
		Project.current!.settings.showGrid = !Project.current!.settings.showGrid;
		await Project.current!.settings.save();
		Scene.Map.current?.showGrid(Project.current!.settings.showGrid);
		setDisplayRefresh((v) => v + 1);
	};

	const handleChangeShowHideSquareInformation = async () => {
		Project.current!.settings.showSquareInformation = !Project.current!.settings.showSquareInformation;
		await Project.current!.settings.save();
		Scene.Map.current?.showSquareCoordinates(Project.current!.settings.showSquareInformation);
		setDisplayRefresh((v) => v + 1);
	};

	const handleChangeShowHidePreviewObjectsBoxes = async () => {
		Project.current!.settings.showPreviewObjectsBoxes = !Project.current!.settings.showPreviewObjectsBoxes;
		await Project.current!.settings.save();
		Scene.Map.current?.showPreviewObjectsBoxes(Project.current!.settings.showPreviewObjectsBoxes);
		setDisplayRefresh((v) => v + 1);
	};

	const play = async () => await openGame(currentProject!.location);

	const handlePlay = async () => {
		if (canSaveAll) {
			setPendingUnsavedAction('play');
		} else {
			await play();
		}
	};

	const continueAfterUnsavedPrompt = async (action: PendingUnsavedAction | null) => {
		if (action === 'play') {
			await play();
		} else if (action === 'deploy') {
			setDialogType(DIALOG_TYPE.DEPLOY);
		}
	};

	const handleCancelSaveAction = async () => {
		setPendingUnsavedAction(null);
	};

	const handleRejectSaveAction = async () => {
		const action = pendingUnsavedAction;
		setPendingUnsavedAction(null);
		await continueAfterUnsavedPrompt(action);
	};

	const handleAcceptSaveAction = async () => {
		setIsLoading(true);
		try {
			await handleSaveAll();
			const action = pendingUnsavedAction;
			setPendingUnsavedAction(null);
			await continueAfterUnsavedPrompt(action);
		} finally {
			setIsLoading(false);
		}
	};

	const handleAbout = async () => {
		setDialogType(DIALOG_TYPE.ABOUT);
	};

	const handleReportBug = async () => {
		dispatch(setErrorDialog({ message: 'Bug report', stack: '', isBugReport: true }));
	};

	const handleMinimize = async () => {
		await IO.minimize();
	};

	const handleMaximize = async () => {
		if (isMaximized) {
			await IO.unmaximize();
		} else {
			await IO.maximize();
		}
	};

	const handleClose = async () => {
		await IO.close();
	};

	const handleChooseVersion = async () => {
		await IO.invoke('open-version-updater');
	};

	const handleClickHamburgerBack = () => {
		setHamburgerStates((value) => {
			const newList = [...value];
			newList.pop();
			return newList;
		});
	};

	const handleClickHamburger = () => {
		setIsHamburgerOpen((value) => !value);
		setHamburgerStates([]);
	};

	const items: MenuItemType[] = [
		{
			title: t('file'),
			children: [
				{
					title: `${t('new.project')}...`,
					icon: <AiOutlineFileAdd />,
					onClick: handleNewProject,
					shortcut: [SPECIAL_KEY.CTRL, SPECIAL_KEY.ALT, KEY.N],
				},
				{
					title: `${t('open.project')}...`,
					icon: <AiOutlineFolderOpen />,
					onClick: handleOpenDialogProject,
					children:
						projects.length === 0
							? undefined
							: projects.map((project) => ({
									title: project.name,
									onClick: () => handleOpenProject(project),
								})),
				},
				...(Constants.IS_DESKTOP
					? [
							{
								title: `${t('clean.recent.projects')}...`,
								icon: <AiOutlineClear />,
								onClick: handleCleanRecentProjects,
							},
							{
								title: `${t('open.project.folder')}...`,
								icon: <AiOutlineFolder />,
								onClick: handleOpenProjectFolder,
								disabled: !isProjectOpened,
							},
							{
								title: `${t('open.br.folder')}...`,
								icon: <AiOutlineFolder />,
								onClick: handleOpenBRFolder,
								disabled: !isProjectOpened,
							},
						]
					: [
							{
								title: (
									<>
										{`${t('import.project')}...`}
										<input
											ref={importFileInputRef}
											type='file'
											hidden
											onChange={handleImportFileChange}
											accept='.zip'
										/>
									</>
								),
								icon: <BiImport />,
								onClick: handleImport,
								shortcut: [SPECIAL_KEY.CTRL, KEY.I],
							},
							{
								title: `${t('export.project')}...`,
								icon: <BiExport />,
								disabled: !isProjectOpened,
								onClick: handleExport,
								shortcut: [SPECIAL_KEY.CTRL, KEY.E],
							},
						]),
				{
					title: t('save'),
					icon: <BiSave />,
					disabled: !canSave,
					onClick: handleSave,
					shortcut: [SPECIAL_KEY.CTRL, KEY.S],
				},
				{
					title: t('save.all'),
					icon: <LuSaveAll />,
					disabled: !canSaveAll,
					onClick: handleSaveAll,
					shortcut: [SPECIAL_KEY.CTRL, SPECIAL_KEY.SHIFT, KEY.S],
				},
				{
					title: t('back.last.save'),
					icon: <FaBackward />,
					disabled: !canSaveAll,
					onClick: handleBackSaveProject,
				},
				{
					title: `${t('deploy')}...`,
					icon: <LuRocket />,
					onClick: handleDeploy,
					disabled: !isProjectOpened,
				},
				{
					title: t('close'),
					icon: <MdClose />,
					disabled: !isProjectOpened,
					onClick: handleCloseProject,
					shortcut: [SPECIAL_KEY.CTRL, KEY.Q],
				},
				...(Constants.IS_DESKTOP
					? []
					: [
							{
								title: t('clear.all.cache'),
								icon: <AiOutlineClear />,
								onClick: handleClearAllCache,
							},
						]),
			],
		},
		{
			title: t('edition'),
			children: [
				{
					title: t('undo'),
					icon: <IoIosUndo />,
					disabled: !canUndo,
					onClick: handleUndo,
					shortcut: [SPECIAL_KEY.CTRL, KEY.Z],
				},
				{
					title: t('redo'),
					icon: <IoIosRedo />,
					disabled: !canRedo,
					onClick: handleRedo,
					shortcut: [SPECIAL_KEY.CTRL, SPECIAL_KEY.SHIFT, KEY.Z],
				},
				{
					title: t('move.cursor.square.up'),
					icon: <FaArrowUp />,
					disabled: !isInMap,
					onClick: handleMoveCursorSquareUp,
					shortcut: [SPECIAL_KEY.CTRL, KEY.ARROW_UP],
				},
				{
					title: t('move.cursor.pixel.up'),
					icon: <AiOutlineArrowUp />,
					disabled: !isInMap,
					onClick: handleMoveCursorPixelUp,
					shortcut: [SPECIAL_KEY.CTRL, SPECIAL_KEY.SHIFT, KEY.ARROW_UP],
				},
				{
					title: t('move.cursor.square.down'),
					icon: <FaArrowDown />,
					disabled: !isInMap,
					onClick: handleMoveCursorSquareDown,
					shortcut: [SPECIAL_KEY.CTRL, KEY.ARROW_DOWN],
				},
				{
					title: t('move.cursor.pixel.down'),
					icon: <AiOutlineArrowDown />,
					disabled: !isInMap,
					onClick: handleMoveCursorPixelDown,
					shortcut: [SPECIAL_KEY.CTRL, SPECIAL_KEY.SHIFT, KEY.ARROW_DOWN],
				},
				{
					title: t('zoom.in'),
					icon: <AiOutlineZoomIn />,
					disabled: !isInMap,
					onClick: handleZoomIn,
					shortcut: [SPECIAL_KEY.SHIFT, KEY.ARROW_DOWN],
				},
				{
					title: t('zoom.out'),
					icon: <AiOutlineZoomOut />,
					disabled: !isInMap,
					onClick: handleZoomOut,
					shortcut: [SPECIAL_KEY.SHIFT, KEY.ARROW_DOWN],
				},
			],
		},
		{
			title: t('management'),
			children: [
				{
					title: `${t('data.manager')}...`,
					icon: <BsDatabase />,
					onClick: handleDataManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('systems.manager')}...`,
					icon: <BsClipboardData />,
					onClick: handleSystemsManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('variables.manager')}...`,
					icon: <TbNumbers />,
					onClick: handleVariablesManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('collisions.manager')}...`,
					icon: <FaArrowsAlt />,
					onClick: handleCollisionsManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('keyboard.controls')}...`,
					icon: <FaRegKeyboard />,
					onClick: handleKeyboardManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('languages.manager')}...`,
					icon: <LuLanguages />,
					onClick: handleLanguagesManager,
					disabled: !isProjectOpened,
				},
				...(Constants.IS_DESKTOP
					? [
							{
								title: 'DLCs',
								icon: <MdOutlineAddchart />,
								onClick: handleDLCsManager,
								disabled: !isProjectOpened,
							},
						]
					: []),
				{
					title: `${t('plugins.manager')}...`,
					icon: <FaPlug />,
					onClick: handlePluginsManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('pictures.manager')}...`,
					icon: <AiOutlinePicture />,
					onClick: handlePicturesManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('videos.manager')}...`,
					icon: <TfiVideoClapper />,
					onClick: handleVideosManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('songs.manager')}...`,
					icon: <BsMusicNote />,
					onClick: handleSongsManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('shapes.manager')}...`,
					icon: <BiPyramid />,
					onClick: handleShapesManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('fonts.manager')}...`,
					icon: <AiOutlineFontSize />,
					onClick: handleFontsManager,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('autotiles.tool')}...`,
					icon: <MdAutoAwesomeMosaic />,
					onClick: handleAutotiles,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('walls.tool')}...`,
					icon: <GiBrickWall />,
					onClick: handleWalls,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('threed.objects.tool')}...`,
					icon: <BiCube />,
					onClick: handleObjects3D,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('mountains.tool')}...`,
					icon: <LuMountain />,
					onClick: handleMountains,
					disabled: !isProjectOpened,
				},
			],
		},
		{
			title: t('options'),
			children: [
				...(Constants.IS_DESKTOP
					? [
							{
								title: `${t('set.br.path.folder')}...`,
								onClick: handleSetBRPathFolder,
								disabled: !isProjectOpened,
							},
						]
					: []),
				{
					title: `${t('debug.options')}...`,
					onClick: handleDebugOptions,
					disabled: !isProjectOpened,
				},
				{
					title: `${t('general.options')}...`,
					onClick: handleGeneralOptions,
				},
				{
					title: `${t('change.language')}...`,
					onClick: handleChangeLanguage,
				},
			],
		},
		{
			title: t('display'),
			children: [
				{
					title: t('show.hide.grid'),
					checked: isProjectOpened && Project.current!.settings.showGrid,
					onClick: handleChangeShowHideGrid,
					disabled: !isProjectOpened,
				},
				{
					title: t('show.hide.square.information'),
					checked: isProjectOpened && Project.current!.settings.showSquareInformation,
					onClick: handleChangeShowHideSquareInformation,
					disabled: !isProjectOpened,
				},
				{
					title: t('show.hide.preview.objects.boxes'),
					checked: isProjectOpened && Project.current!.settings.showPreviewObjectsBoxes,
					onClick: handleChangeShowHidePreviewObjectsBoxes,
					disabled: !isProjectOpened,
				},
			],
		},
		{
			title: t('test'),
			children: [
				{
					title: t('play'),
					icon: <BsPlay />,
					disabled: !isProjectOpened,
					onClick: handlePlay,
					shortcut: [SPECIAL_KEY.CTRL, KEY.P],
				},
			],
		},
		{
			title: t('help'),
			children: [
				{
					title: `${t('about')}...`,
					icon: <AiOutlineInfoCircle />,
					onClick: handleAbout,
				},
				{
					title: `${t('report.bug.tool')}...`,
					icon: <BsBug />,
					onClick: handleReportBug,
				},
			],
		},
	];

	// Triggers handling
	useEffect(() => {
		if (triggers.newProject) {
			dispatch(triggerNewProject(false));
			handleNewProject().catch(console.error);
		} else if (triggers.importProject) {
			dispatch(triggerImportProject(false));
			handleImport().catch(console.error);
		} else if (triggers.openDialogProject) {
			dispatch(triggerOpenDialogProject(false));
			handleOpenDialogProject().catch(console.error);
		} else if (triggers.openProject) {
			dispatch(triggerOpenProject(null));
			handleOpenProject(triggers.openProject).catch(console.error);
		} else if (triggers.openProjectFolder) {
			dispatch(triggerOpenProjectFolder(false));
			handleOpenProjectFolder().catch(console.error);
		} else if (triggers.save) {
			dispatch(triggerSave(false));
			handleSave().catch(console.error);
		} else if (triggers.saveAll) {
			dispatch(triggerSaveAll(false));
			handleSaveAll().catch(console.error);
		} else if (triggers.data) {
			dispatch(triggerData(false));
			handleDataManager().catch(console.error);
		} else if (triggers.systems) {
			dispatch(triggerSystems(false));
			handleSystemsManager().catch(console.error);
		} else if (triggers.variables) {
			dispatch(triggerVariables(false));
			handleVariablesManager().catch(console.error);
		} else if (triggers.collisions) {
			dispatch(triggerCollisions(false));
			handleCollisionsManager().catch(console.error);
		} else if (triggers.plugins) {
			dispatch(triggerPlugins(false));
			handlePluginsManager().catch(console.error);
		} else if (triggers.dlcs) {
			dispatch(triggerDLCs(false));
			handleDLCsManager().catch(console.error);
		} else if (triggers.keyboard) {
			dispatch(triggerKeyboard(false));
			handleKeyboardManager().catch(console.error);
		} else if (triggers.languages) {
			dispatch(triggerLanguages(false));
			handleLanguagesManager().catch(console.error);
		} else if (triggers.pictures) {
			dispatch(triggerPictures(false));
			handlePicturesManager().catch(console.error);
		} else if (triggers.videos) {
			dispatch(triggerVideos(false));
			handleVideosManager().catch(console.error);
		} else if (triggers.songs) {
			dispatch(triggerSongs(false));
			handleSongsManager().catch(console.error);
		} else if (triggers.shapes) {
			dispatch(triggerShapes(false));
			handleShapesManager().catch(console.error);
		} else if (triggers.fonts) {
			dispatch(triggerFonts(false));
			handleFontsManager().catch(console.error);
		} else if (triggers.autotiles) {
			dispatch(triggerAutotiles(false));
			handleAutotiles().catch(console.error);
		} else if (triggers.walls) {
			dispatch(triggerWalls(false));
			handleWalls().catch(console.error);
		} else if (triggers.objects3D) {
			dispatch(triggerObjects3D(false));
			handleObjects3D().catch(console.error);
		} else if (triggers.mountains) {
			dispatch(triggerMountains(false));
			handleMountains().catch(console.error);
		} else if (triggers.play) {
			dispatch(triggerPlay(false));
			handlePlay().catch(console.error);
		}
	}, [triggers]);

	useEffect(() => {
		if (Constants.IS_DESKTOP) {
			void IO.invoke('get-startup-project')
				.then(async (folderPath) => {
					if (typeof folderPath === 'string') {
						await handleOpenProjectFolderPath(folderPath);
					}
				})
				.catch(console.error);
			void IO.getOS()
				.then((os) => setIsMac(os === OS_KIND.DARWIN))
				.catch(console.error);
			IO.onMaximized(() => {
				setIsMaximized(true);
			});
			IO.onUnmaximized(() => {
				setIsMaximized(false);
			});
		}
	}, []);

	const getMenuHamburger = () => {
		let list = items;
		for (const state of hamburgerStates) {
			const { children } = list[state];
			if (children) {
				list = children;
			}
		}
		return (
			<Menu>
				{list.map((item: MenuItemType, index: number) => {
					const handleClick = async () => {
						if (item.onClick) {
							await item.onClick();
							setIsHamburgerOpen(false);
							setHamburgerStates([]);
						} else {
							setHamburgerStates((value) => [...value, index]);
						}
					};
					return (
						<MenuItem key={index} icon={item.icon} disabled={item.disabled} onClick={handleClick}>
							{item.title as ReactElement}
						</MenuItem>
					);
				})}
			</Menu>
		);
	};

	const getDialog = () => {
		switch (dialogType) {
			case DIALOG_TYPE.NEW_PROJECT:
				return <DialogNewProject setIsOpen={handleSetIsDialogOpen} onAccept={handleAcceptNewProject} />;
			case DIALOG_TYPE.DEPLOY:
				return <DialogDeploy setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.DATA:
				return <DialogData setIsOpen={handleSetIsDialogOpen} selectedTroopID={usageTroopID} />;
			case DIALOG_TYPE.SYSTEMS:
				return (
					<DialogSystems
						setIsOpen={handleSetIsDialogOpen}
						initialTabIndex={
							variableUsageSystemsTarget?.reactionID !== undefined
								? 5
								: variableUsageSystemsTarget?.modelID !== undefined ||
									  variableUsageSystemsTarget?.modelKind
									? 6
									: undefined
						}
						selectedReactionID={variableUsageSystemsTarget?.reactionID}
						selectedModelID={variableUsageSystemsTarget?.modelID}
						selectedModelKind={variableUsageSystemsTarget?.modelKind}
						selectedEventIndex={variableUsageSystemsTarget?.eventIndex}
						selectedStateID={variableUsageSystemsTarget?.stateID}
					/>
				);
			case DIALOG_TYPE.VARIABLES:
				return <DialogVariables setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.COLLISIONS:
				return <DialogCollisions setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.KEYBOARD:
				return <DialogKeyboardControls setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.LANGUAGES:
				return <DialogLanguages setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.PLUGINS:
				return <DialogPlugins setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.DLCS:
				return <DialogDLCs setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.PICTURES:
				return <DialogPictures setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.VIDEOS:
				return <DialogVideos manager setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.SONGS:
				return <DialogSongs setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.SHAPES:
				return <DialogShapes setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.FONTS:
				return <DialogFonts manager setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.AUTOTILES:
				return <DialogCollisions kind={PICTURE_KIND.AUTOTILES} setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.WALLS:
				return <DialogCollisions kind={PICTURE_KIND.WALLS} setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.OBJECTS_3D:
				return <DialogObjects3DPreview manager setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.MOUNTAINS:
				return <DialogCollisions kind={PICTURE_KIND.MOUNTAINS} setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.LOCATION_FOLDER_BR:
				return <DialogPathLocation setIsOpen={handleSetIsDialogOpen} locationType={LOCATION_TYPE.BR} />;
			case DIALOG_TYPE.DEBUG_OPTIONS:
				return <DialogDebugOptions setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.GENERAL_OPTIONS:
				return <DialogGeneralOptions setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.CHANGE_LANGUAGE:
				return <DialogChangeLanguage setIsOpen={handleSetIsDialogOpen} />;
			case DIALOG_TYPE.ABOUT:
				return <DialogAbout setIsOpen={handleSetIsDialogOpen} />;
			default:
				return null;
		}
	};

	return (
		<>
			<div className='mainMenuBar'>
				<img className='logo' src={'./favicon.ico'} alt='logo' />
				{isProjectOpened && (
					<div className='mobileOnly noTitleDrag'>
						<Menu
							horizontal
							isActivable
							activeIndex={projectMenuIndex}
							setActiveIndex={updateProjectMenuIndex}
						>
							<MenuItem icon={<LuFolders />}></MenuItem>
							<MenuItem icon={<MdOutlineWallpaper />}></MenuItem>
							<MenuItem icon={<FiMap />}></MenuItem>
						</Menu>
					</div>
				)}
				<div className='mobileHidden noTitleDrag'>
					<MenuCustom items={items} horizontal allowKeyboard={!dialogsOpen} openOnClick />
				</div>
				<Flex one />
				{hamburgerStates.length > 0 && (
					<div className='hamburger noTitleDrag' onClick={handleClickHamburgerBack}>
						<IoMdArrowBack />
					</div>
				)}
				<div className='hamburger noTitleDrag' onClick={handleClickHamburger}>
					<RxHamburgerMenu />
				</div>
				{isHamburgerOpen && (
					<div className='relative noTitleDrag'>
						<div className='hamburgerOpen menuSubContent'>{getMenuHamburger()}</div>
					</div>
				)}
				{Constants.IS_DESKTOP && (
					<>
						<span className='textSmallDetail'>RPG Paper Maker</span>
						<button
							className='versionButton noTitleDrag'
							type='button'
							title='Choose an RPG Paper Maker version'
							onClick={handleChooseVersion}
						>
							{Project.VERSION}
						</button>
					</>
				)}
				{Constants.IS_DESKTOP && !isMac && (
					<>
						<Flex one />
						<Flex fillHeight className='noTitleDrag'>
							<Button square backgroundOnHoverOnly onClick={handleMinimize}>
								<VscChromeMinimize />
							</Button>
							<Button square backgroundOnHoverOnly onClick={handleMaximize}>
								{isMaximized ? <VscChromeRestore /> : <VscChromeMaximize />}
							</Button>
							<Button buttonType={BUTTON_TYPE.RED} square backgroundOnHoverOnly onClick={handleClose}>
								<VscChromeClose />
							</Button>
						</Flex>
					</>
				)}
			</div>
			<Toolbar />
			{getDialog()}
			{isDialogWarningProjectVersionOpen && (
				<Dialog
					isOpen
					title={t('warning')}
					footer={<FooterOK onOK={handleCloseWarningProjectVersionOpen} />}
					onClose={handleCloseWarningProjectVersionOpen}
				>
					<p>
						{isWarning2011 && (!Constants.IS_DESKTOP || navigator.userAgent.includes('Win'))
							? (() => {
									const linkText = 'RPG Paper Maker 2.0.11';
									const index = warningVersionMessage.indexOf(linkText);
									if (index === -1) return warningVersionMessage;
									return (
										<>
											{warningVersionMessage.substring(0, index)}
											<a
												href='#'
												onClick={(e) => {
													e.preventDefault();
													void openWebsite(
														'https://github.com/RPG-Paper-Maker/RPG-Paper-Maker/releases/download/2.0.11/RPG.Paper.Maker.2.0.11.zip',
													);
												}}
											>
												{linkText}
											</a>
											{warningVersionMessage.substring(index + linkText.length)}
										</>
									);
								})()
							: warningVersionMessage}
					</p>
				</Dialog>
			)}
			{!!currentVersion && (
				<Dialog
					isOpen
					title={t('conversion.needed')}
					footer={
						<FooterNoYes onYes={handleAcceptUpdateProjectVersion} onNo={handleRejectUpdateProjectVersion} />
					}
					onClose={handleRejectUpdateProjectVersion}
				>
					<p>
						{t('update.project.version', { currentVersion: currentVersion, newVersion: Project.VERSION })}
					</p>
				</Dialog>
			)}
			{!!corruptedProject && !isDialogManageBackupsOpen && (
				<Dialog
					isOpen
					title={t('warning')}
					footer={<FooterOK onOK={handleAcceptCorruptedFiles} />}
					onClose={handleAcceptCorruptedFiles}
				>
					<div className='warning'>{t('warning.corrupted.files')}</div>
				</Dialog>
			)}
			{!!corruptedProject && (
				<DialogManageBackups
					isOpen={isDialogManageBackupsOpen}
					setIsOpen={handleCloseManageBackups}
					project={corruptedProject}
				/>
			)}
			{!!warningImportPath && (
				<Dialog
					isOpen
					title={t('warning')}
					footer={<FooterNoYes onNo={handleRejectImport} onYes={handleAcceptImport} />}
					onClose={handleRejectImport}
				>
					<p>{t('warning.project.exist.overwrite', { path: warningImportPath })}</p>
				</Dialog>
			)}
			{isDialogWarningClearAllCacheOpen && (
				<Dialog
					isOpen
					title={t('warning')}
					isLoading={isLoading}
					footer={<FooterNoYes onNo={handleRejectClearAllCache} onYes={handleAcceptClearAllCache} />}
					onClose={handleRejectClearAllCache}
				>
					<div className='warning textCenter'>{t('warning.clearing.cache')}</div>
				</Dialog>
			)}
			{pendingUnsavedAction !== null && (
				<Dialog
					title={t('warning')}
					isOpen={pendingUnsavedAction !== null}
					isLoading={isLoading}
					footer={
						<FooterCancelNoYes
							onCancel={handleCancelSaveAction}
							onNo={handleRejectSaveAction}
							onYes={handleAcceptSaveAction}
						/>
					}
					onClose={handleRejectSaveAction}
				>
					<div className='textCenter'>{t('you.have.maps.not.saved')}</div>
				</Dialog>
			)}
			{isDialogWarningProjectLocationExist && (
				<Dialog
					isOpen
					title={t('warning')}
					footer={<FooterOK onOK={handleCloseWarningProjectLocationExist} />}
					onClose={handleCloseWarningProjectLocationExist}
				>
					<div className='textCenter'>{t('path.location.doesnt.exists')}.</div>
				</Dialog>
			)}
			{isDialogWarningPortalPath && (
				<Dialog
					isOpen
					title={t('warning')}
					footer={<FooterOK onOK={handleCloseWarningPortalPath} />}
					onClose={handleCloseWarningPortalPath}
				>
					<p>{t('warning.project.portal.path')}</p>
				</Dialog>
			)}
			{warningLocalPluginsMessage && (
				<Dialog
					isOpen
					title={t('warning')}
					footer={<FooterOK onOK={handleCloseWarningLocalPluginsMessage} />}
					onClose={handleCloseWarningLocalPluginsMessage}
				>
					<p>{warningLocalPluginsMessage}</p>
				</Dialog>
			)}
		</>
	);
}

export default MainMenuBar;
