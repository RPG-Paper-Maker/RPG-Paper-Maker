/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import {
	BUTTON_TYPE,
	Constants,
	DYNAMIC_VALUE_KIND,
	ELEMENT_MAP_KIND,
	INPUT_TYPE_WIDTH,
	IO,
	Paths,
	PICTURE_KIND,
	SONG_KIND,
	Utils,
} from '../../common';
import {
	copyFolder,
	copyPublicFile,
	copyPublicFolder,
	createFile,
	createFolder,
	flushPendingWrites,
	getFolders,
	removeFolder,
} from '../../common/Platform';
import { DynamicValue } from '../../core/DynamicValue';
import { Project } from '../../core/Project';
import { EngineSettings } from '../../data/EngineSettings';
import { getEngineUpdate, type EngineUpdate } from '../../data/EngineVersion';
import { Model, Scene } from '../../Editor';
import { MapObjectCommandType } from '../../models';
import { ProjectUpdater } from '../../projectUpdater/ProjectUpdater';
import { RootState, setCurrentProject, setCurrentTreeMapTag, setProjects } from '../../store';
import Button from '../Button';
import Checkbox from '../Checkbox';
import Flex from '../Flex';
import InputText from '../InputText';
import Tooltip from '../Tooltip';
import Dialog from './Dialog';
import FooterCancelOK from './footers/FooterCancelOK';
import FooterNoYes from './footers/FooterNoYes';
import FooterOK from './footers/FooterOK';

enum PROJECT_TYPE {
	BLANK,
	DEFAULT,
	TUTORIAL,
}

type DLCProject = {
	name: string;
	path: string;
};

type Props = {
	setIsOpen: (b: boolean) => void;
	onAccept: (data: Model.ProjectPreview) => void;
};

const resetPlaySong = (song: Model.PlaySong) => {
	song.id = -1;
	song.songID = DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, -1);
};

const resetDialogBoxTypewriterSound = (command: MapObjectCommandType[]) => {
	const iterator = { i: 0 };
	const skipDynamic = () => {
		if (Utils.initializeBoolCommand(command, iterator)) {
			DynamicValue.createCommand(command, iterator);
		}
	};
	const skipIndex = () => {
		if (Utils.initializeBoolCommand(command, iterator)) {
			iterator.i++;
		}
	};
	for (let i = 0; i < 9; i++) {
		skipDynamic();
	}
	skipIndex();
	skipDynamic();
	skipDynamic();
	skipIndex();
	for (let i = 0; i < 9; i++) {
		skipDynamic();
	}
	skipIndex();
	skipDynamic();
	if (!Utils.initializeBoolCommand(command, iterator)) {
		return;
	}
	const start = iterator.i;
	const sound = DynamicValue.createCommand(command, iterator, true);
	if (sound.kind !== DYNAMIC_VALUE_KIND.NUMBER) {
		return;
	}
	sound.value = -1;
	const newSound: MapObjectCommandType[] = [];
	sound.getCommand(newSound, true);
	command.splice(start, iterator.i - start, ...newSound);
};

function DialogNewProject({ setIsOpen, onAccept }: Props) {
	const { t } = useTranslation();

	const [focusFirst, setFocustFirst] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [projectName, setProjectName] = useState(t('project.without.name'));
	const [folderName, setFolderName] = useState(t('project.without.name.folder'));
	const [isAutoGenerate, setIsAutoGenerate] = useState(true);
	const [location, setLocation] = useState(Paths.getRPMGamesFolder());
	const [projectType, setProjectType] = useState(PROJECT_TYPE.DEFAULT);
	const [dlcProjects, setDLCProjects] = useState<DLCProject[]>([]);
	const [selectedDLCProject, setSelectedDLCProject] = useState<DLCProject | null>(null);
	const [isDialogConfirmOpen, setIsDialogConfirmOpen] = useState(false);
	const [isPermissionError, setIsPermissionError] = useState(false);
	const [dlcEngineUpdate, setDLCEngineUpdate] = useState<EngineUpdate | null>(null);

	const projects = useSelector((state: RootState) => state.projects.list);

	const dispatch = useDispatch();

	const getcompleteLocation = () => Paths.join(location, folderName);

	useEffect(() => {
		const loadDLCProjects = async () => {
			if (!Constants.IS_DESKTOP) {
				return;
			}
			const dlcsPath = Paths.join(window.env.appPath, Paths.DLCS);
			const dlcs = await IO.getFolders(dlcsPath);
			const projects = await Promise.all(
				dlcs.map(async (dlc) => {
					const projectsPath = Paths.join(dlcsPath, dlc, 'Projects');
					const names = await IO.getFolders(projectsPath);
					return names.map((name) => ({ name, path: Paths.join(projectsPath, name) }));
				}),
			);
			setDLCProjects(projects.flat());
		};
		void loadDLCProjects();
	}, []);

	const checkValidAccept: () => Promise<boolean> = async () => {
		if (!folderName) {
			return false;
		}
		// Check if folder name already exists in this folder location
		const projectsFolders = await getFolders(location);
		if (projectsFolders.find((name) => folderName === name)) {
			setIsDialogConfirmOpen(true);
			return false;
		}
		return true;
	};

	const accept = () => {
		onAccept(Model.ProjectPreview.create(projectName, getcompleteLocation()));
		setIsOpen(false);
	};

	const checkDLCProjectVersion = async () => {
		if (!selectedDLCProject) {
			return true;
		}
		const update = await getEngineUpdate();
		if (!update) {
			return true;
		}
		setDLCEngineUpdate(update);
		return false;
	};

	const replaceProject = async () => {
		if (!(await checkDLCProjectVersion())) {
			return;
		}
		setIsLoading(true);
		setIsDialogConfirmOpen(false);
		if (Scene.Map.current) {
			Scene.Map.current.close();
			Scene.Map.current = null;
		}
		Project.current?.close();
		Project.current = null;
		dispatch(setCurrentTreeMapTag(null));
		dispatch(setCurrentProject(null));
		await flushPendingWrites();
		await removeFolder(getcompleteLocation());
		try {
			await createProject();
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			if (msg.includes('EPERM') || msg.includes('operation not permitted')) {
				setIsLoading(false);
				setIsPermissionError(true);
				return;
			}
			throw e;
		}
		accept();
	};

	const cancelCreation = () => {
		setIsDialogConfirmOpen(false);
	};

	const createProject = async () => {
		setIsLoading(true);
		if (Scene.Map.current) {
			Scene.Map.current.close();
		}
		Scene.Map.current = null;
		const completeLocation = getcompleteLocation();
		const project = new Project(completeLocation);
		Project.current = project;
		const folderPath = project.getPath();
		await createFolder(project.getPath());
		Scene.Map.currentSelectedMapElementKind = ELEMENT_MAP_KIND.FLOOR;
		if (selectedDLCProject) {
			await copyFolder(selectedDLCProject.path, project.getPath());
			await ProjectUpdater.updateDLCProject();
		} else if (projectType === PROJECT_TYPE.TUTORIAL) {
			await copyPublicFolder([Paths.TUTORIAL], project.getPath());
		} else {
			for (const file of Paths.ALL_JSON) {
				await copyPublicFile(Paths.join(Paths.DEFAULT, file), Paths.join(project.getPath(), file));
			}
			await createFolder(project.getPathMaps());
		}
		await createFile(Paths.join(folderPath, Paths.FILE_GAME_RPMG), '');
		await createFolder(project.getPathSaves());
		await createFolder(Paths.join(project.getPath(), Paths.PICTURES));
		await createFolder(Paths.join(project.getPath(), Paths.HUD));
		await createFolder(Paths.join(project.getPath(), Paths.ANIMATIONS));
		await createFolder(Paths.join(project.getPath(), Paths.BARS));
		await createFolder(Paths.join(project.getPath(), Paths.FACESETS));
		await createFolder(Paths.join(project.getPath(), Paths.ICONS));
		await createFolder(Paths.join(project.getPath(), Paths.HUD_PICTURES));
		await createFolder(Paths.join(project.getPath(), Paths.TITLE_SCREEN));
		await createFolder(Paths.join(project.getPath(), Paths.WINDOW_SKINS));
		await createFolder(Paths.join(project.getPath(), Paths.GAME_OVER));
		await createFolder(Paths.join(project.getPath(), Paths.TEXTURES2D));
		await createFolder(Paths.join(project.getPath(), Paths.AUTOTILES));
		await createFolder(Paths.join(project.getPath(), Paths.BATTLERS));
		await createFolder(Paths.join(project.getPath(), Paths.CHARACTERS));
		await createFolder(Paths.join(project.getPath(), Paths.MOUNTAINS));
		await createFolder(Paths.join(project.getPath(), Paths.OBJECTS_3D));
		await createFolder(Paths.join(project.getPath(), Paths.TILESETS));
		await createFolder(Paths.join(project.getPath(), Paths.WALLS));
		await createFolder(Paths.join(project.getPath(), Paths.SKYBOXES));
		await createFolder(Paths.join(project.getPath(), Paths.PARTICLES));
		await createFolder(Paths.join(project.getPath(), Paths.VIDEOS));
		await createFolder(Paths.join(project.getPath(), Paths.SONGS));
		await createFolder(Paths.join(project.getPath(), Paths.MUSICS));
		await createFolder(Paths.join(project.getPath(), Paths.BACKGROUND_SOUNDS));
		await createFolder(Paths.join(project.getPath(), Paths.SOUNDS));
		await createFolder(Paths.join(project.getPath(), Paths.MUSIC_EFFECTS));
		await createFolder(Paths.join(project.getPath(), Paths.SHAPES));
		await createFolder(Paths.join(project.getPath(), Paths.OBJ_COLLISIONS));
		await createFolder(Paths.join(project.getPath(), Paths.MTL));
		await createFolder(Paths.join(project.getPath(), Paths.OBJ));
		await createFolder(Paths.join(project.getPath(), Paths.GLTF));
		await createFolder(Paths.join(project.getPath(), Paths.FONTS));
		await createFolder(Paths.join(project.getPath(), Paths.STYLES));
		await createFolder(Paths.join(project.getPath(), Paths.PLUGINS));
		await createFolder(Paths.join(project.getPath(), Paths.TEST));

		await project.load();
		if (Constants.IS_DESKTOP) {
			project.systems.PATH_BR = Paths.join(Paths.DIST, Paths.BR);
			project.systems.PATH_DLCS = Paths.join(window.env.appPath, Paths.DLCS);
		}
		if (projectType !== PROJECT_TYPE.TUTORIAL && !selectedDLCProject) {
			await Model.Map.createDefaultMap(1, t('starting.map'));
			await Model.Map.createDefaultMap(2, t('default'));
			project.translateDefaults();
		}
		await project.keyboard.applyKeyboardLayout();
		project.settings.projectVersion = Project.VERSION;
		if (Constants.IS_MOBILE) {
			project.settings.projectMenuIndex = 2;
		}
		project.systems.projectName.updateMainName(projectName);
		if (projectType === PROJECT_TYPE.BLANK) {
			project.classes.list = [Model.Class.createDefault() as Model.Class];
			project.classes.list[0].id = 1;
			project.heroes.list = [Model.Hero.createDefault() as Model.Hero];
			project.heroes.list[0].id = 1;
			project.items.list = [Model.CommonSkillItem.createDefault() as Model.CommonSkillItem];
			project.items.list[0].id = 1;
			project.skills.list.splice(5);
			project.skills.list[0].animationTargetID = DynamicValue.create(DYNAMIC_VALUE_KIND.NONE);
			for (const skill of project.skills.list) {
				skill.pictureID = -1;
			}
			project.weapons.list = [Model.CommonSkillItem.createDefault() as Model.CommonSkillItem];
			project.weapons.list[0].id = 1;
			project.armors.list = [Model.CommonSkillItem.createDefault() as Model.CommonSkillItem];
			project.armors.list[0].id = 1;
			project.monsters.list = [Model.Monster.createDefault() as Model.Monster];
			project.monsters.list[0].id = 1;
			project.troops.list = [Model.Troop.createDefault() as Model.Troop];
			project.troops.list[0].id = 1;
			project.tilesets.list = [Model.Tileset.createDefault() as Model.Tileset];
			project.tilesets.list[0].id = 1;
			project.animations.list = [Model.Animation.createDefault() as Model.Animation];
			project.animations.list[0].id = 1;
			project.status.list.splice(1);
			for (const status of project.status.list) {
				status.pictureID = -1;
			}
			project.specialElements.autotiles = [Model.Autotile.createDefault() as Model.Autotile];
			project.specialElements.autotiles[0].id = 1;
			project.specialElements.walls = [Model.SpecialElement.createDefault() as Model.SpecialElement];
			project.specialElements.walls[0].id = 1;
			project.specialElements.mountains = [Model.Mountain.createDefault() as Model.Mountain];
			project.specialElements.mountains[0].id = 1;
			project.specialElements.objects3D = [Model.Object3D.createDefault() as Model.Object3D];
			project.specialElements.objects3D[0].id = 1;
			for (const [k, v] of project.pictures.list.entries()) {
				switch (k) {
					case PICTURE_KIND.WINDOW_SKINS:
					case PICTURE_KIND.CHARACTERS:
					case PICTURE_KIND.TITLE_SCREENS:
						v.splice(2);
						break;
					case PICTURE_KIND.BARS:
						break;
					default:
						v.splice(1);
						break;
				}
			}
			for (const [, v] of project.shapes.list.entries()) {
				v.splice(1);
			}
			for (const [k, v] of project.songs.list.entries()) {
				v.splice(k === SONG_KIND.MUSIC ? 2 : 1);
			}
			project.videos.list.splice(2);
			project.fonts.list = [];
			project.systems.windowSkins.splice(1);
			project.systems.fontNames[0].isBasic = true;
			resetPlaySong(project.systems.soundCancel);
			resetPlaySong(project.systems.soundCursor);
			resetPlaySong(project.systems.soundConfirmation);
			resetPlaySong(project.systems.soundImpossible);
			resetDialogBoxTypewriterSound(project.systems.dialogBoxbOptions.command);
			project.systems.skyboxes.splice(1);
			project.systems.skyboxes[0].back = -1;
			project.systems.skyboxes[0].front = -1;
			project.systems.skyboxes[0].bot = -1;
			project.systems.skyboxes[0].top = -1;
			project.systems.skyboxes[0].left = -1;
			project.systems.skyboxes[0].right = -1;
			for (const currency of project.systems.currencies) {
				currency.pictureID = -1;
			}
			resetPlaySong(project.battleSystem.battleMusic);
			resetPlaySong(project.battleSystem.battleVictory);
			resetPlaySong(project.battleSystem.battleLevelUp);
			project.battleSystem.elements.splice(1);
			for (const element of project.battleSystem.elements) {
				element.pictureID = -1;
			}
			project.titleScreenGameOver.gameOverBackgroundImageID = -1;
			resetPlaySong(project.titleScreenGameOver.gameOverMusic);
			project.commonEvents.commonReactions.splice(1);
			project.commonEvents.heroObject.states[0].graphicsID = -1;
		}

		await project.save();

		// Update recent projects
		let newList = projects.filter((p) => completeLocation !== p.location);
		newList = [Model.ProjectPreview.create(projectName, completeLocation), ...newList];
		dispatch(setProjects(newList));
		EngineSettings.current.recentProjects = newList;
		await EngineSettings.current.save();
		setIsLoading(false);
	};

	const handleChangeProjectName = (name: string) => {
		if (isAutoGenerate) {
			setFolderName(Utils.formatProjectFolderName(name));
		}
		setProjectName(name);
	};

	const handleChangeFolderName = (name: string) => {
		setFolderName(Utils.formatProjectFolderName(name));
	};

	const handleClickLocation = async () => {
		const folderName = await IO.openFolderDialog(Paths.getRPMGamesFolder());
		if (folderName) {
			setLocation(folderName);
		}
	};

	const handleAccept = async (): Promise<boolean> => {
		if (!folderName || !(await checkDLCProjectVersion())) {
			return false;
		}
		if (await checkValidAccept()) {
			try {
				await createProject();
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e);
				if (msg.includes('EPERM') || msg.includes('operation not permitted')) {
					setIsLoading(false);
					setIsPermissionError(true);
					return false;
				}
				throw e;
			}
			accept();
			return true;
		}
		return false;
	};

	const handleReject = () => {
		setIsOpen(false);
	};

	const handleSelectProjectType = (type: PROJECT_TYPE) => {
		setProjectType(type);
		setSelectedDLCProject(null);
	};

	return (
		<>
			<Dialog
				title={`${t('new.project')}...`}
				isOpen
				heightRefreshKey={dlcProjects.length}
				isLoading={isLoading}
				isDisabled={isDialogConfirmOpen}
				footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
				onClose={handleReject}
			>
				<Flex column spacedLarge>
					<Flex spaced>
						<Flex spaced centerV>
							<div>{t('name')}:</div>
							<InputText
								focusFirst={focusFirst}
								setFocustFirst={setFocustFirst}
								value={projectName}
								onChange={handleChangeProjectName}
							/>
						</Flex>
						{Constants.IS_DESKTOP && (
							<Flex spaced centerV>
								<div>{t('folder.name')}:</div>
								<InputText value={folderName} onChange={handleChangeFolderName} />
							</Flex>
						)}
					</Flex>
					{Constants.IS_DESKTOP && (
						<Flex rightH>
							<Checkbox isChecked={isAutoGenerate} onChange={setIsAutoGenerate}>
								{t('auto.generate')}
							</Checkbox>
						</Flex>
					)}
					{Constants.IS_DESKTOP && (
						<Flex column spaced>
							<div>{t('location')}:</div>
							<Flex spaced centerV>
								<InputText widthType={INPUT_TYPE_WIDTH.FILL} value={location} onChange={setLocation} />
								<Button onClick={handleClickLocation}>...</Button>
							</Flex>
						</Flex>
					)}
					<Flex spaced centerV>
						<div>{t('project.type')}:</div>
						<Flex wrap spaced>
							<Tooltip text={t('blank.tooltip')}>
								<Button
									active={projectType === PROJECT_TYPE.BLANK && !selectedDLCProject}
									onClick={() => handleSelectProjectType(PROJECT_TYPE.BLANK)}
								>
									{t('blank')}
								</Button>
							</Tooltip>
							<Tooltip text={t('default.tooltip')}>
								<Button
									active={projectType === PROJECT_TYPE.DEFAULT && !selectedDLCProject}
									onClick={() => handleSelectProjectType(PROJECT_TYPE.DEFAULT)}
								>
									{t('default')}
								</Button>
							</Tooltip>
							<Tooltip text={t('tutorial.tooltip')}>
								<Button
									active={projectType === PROJECT_TYPE.TUTORIAL && !selectedDLCProject}
									onClick={() => handleSelectProjectType(PROJECT_TYPE.TUTORIAL)}
								>
									{t('tutorial')}
								</Button>
							</Tooltip>
							<Tooltip text='DLC'>
								{dlcProjects.map((project) => (
									<Button
										key={project.path}
										buttonType={BUTTON_TYPE.GREEN_BORDER}
										active={selectedDLCProject?.path === project.path}
										onClick={() => setSelectedDLCProject(project)}
									>
										{project.name}
									</Button>
								))}
							</Tooltip>
						</Flex>
					</Flex>
				</Flex>
			</Dialog>
			<Dialog
				title={t('warning')}
				isOpen={!!dlcEngineUpdate}
				footer={<FooterOK onOK={() => setDLCEngineUpdate(null)} />}
				onClose={() => setDLCEngineUpdate(null)}
			>
				<p>{t('warning.dlc.project.version', dlcEngineUpdate ?? {})}</p>
			</Dialog>
			<Dialog
				title={t('warning')}
				isOpen={isDialogConfirmOpen}
				footer={<FooterNoYes onNo={cancelCreation} onYes={replaceProject} />}
				onClose={cancelCreation}
			>
				<p>{t('warning.project.exist.overwrite', { path: getcompleteLocation() })}</p>
			</Dialog>
			<Dialog
				title={t('warning')}
				isOpen={isPermissionError}
				footer={<FooterOK onOK={() => setIsPermissionError(false)} />}
				onClose={() => setIsPermissionError(false)}
			>
				<p>{t('warning.folder.permission', { path: getcompleteLocation() })}</p>
			</Dialog>
		</>
	);
}

export default DialogNewProject;
