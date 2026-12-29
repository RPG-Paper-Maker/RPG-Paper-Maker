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
import { useDispatch } from 'react-redux';
import { Constants, INPUT_TYPE_WIDTH, IO, OS_KIND, Paths } from '../../common';
import {
	checkFileExists,
	copyFolder,
	copyPublicFile,
	copyPublicFolder,
	createFile,
	createFolder,
	exportFolder,
	getFolders,
	readFile,
	removeFile,
	removeFolder,
	writeJSON,
} from '../../common/Platform';
import { writeProtectedAsset } from '../../core/AssetProtection';
import { LocalFile } from '../../core/LocalFile';
import { Project } from '../../core/Project';
import { Serializable } from '../../core/Serializable';
import { Asset } from '../../models';
import { setLoading, setLoadingBar } from '../../store';
import Button from '../Button';
import Checkbox from '../Checkbox';
import Flex from '../Flex';
import Groupbox from '../Groupbox';
import InputNumber from '../InputNumber';
import InputText from '../InputText';
import RadioButton from '../RadioButton';
import RadioGroup from '../RadioGroup';
import Dialog from './Dialog';
import FooterCancelOK from './footers/FooterCancelOK';
import FooterNoYes from './footers/FooterNoYes';

enum EXPORT_TYPE {
	APPLICATION,
	WEB,
}

const SCRIPTS_DEPLOY_EXCLUDE = ['src', 'main.js.map', 'Platform.js.map'];

type Props = {
	setIsOpen: (b: boolean) => void;
};

function DialogDeploy({ setIsOpen }: Props) {
	const { t } = useTranslation();

	const [warningLocationPath, setWarningLocationPath] = useState<string | null>(null);
	const [location, setLocation] = useState(Paths.getRPMGamesFolder());
	const [exportType, setExportType] = useState(Constants.IS_DESKTOP ? EXPORT_TYPE.APPLICATION : EXPORT_TYPE.WEB);
	const [major, setMajor] = useState(Project.current!.settings.lastMajorVersion);
	const [minor, setMinor] = useState(Project.current!.settings.lastMinorVersion);
	const [protectData, setProtectData] = useState(true);
	const OS_KINDS = [OS_KIND.WIN32, OS_KIND.LINUX, OS_KIND.DARWIN];
	const [targetOSIndex, setTargetOSIndex] = useState(0);
	const [currentOSIndex, setCurrentOSIndex] = useState(0);

	const dispatch = useDispatch();

	useEffect(() => {
		if (Constants.IS_DESKTOP) {
			void IO.getOS()
				.then((os) => {
					const index = Math.max(0, OS_KINDS.indexOf(os));
					setTargetOSIndex(index);
					setCurrentOSIndex(index);
				})
				.catch(console.error);
		}
	}, []);

	const OS_SUFFIXES = ['Windows', 'Linux', 'Mac'];

	const targetOS = OS_KINDS[targetOSIndex];
	const needsTarGz =
		Constants.IS_DESKTOP &&
		exportType === EXPORT_TYPE.APPLICATION &&
		(targetOS === OS_KIND.LINUX || targetOS === OS_KIND.DARWIN);

	const getDeployName = () => {
		const suffix = exportType === EXPORT_TYPE.WEB ? '-Browser' : `-${OS_SUFFIXES[targetOSIndex]}`;
		return `${Paths.getFileName(Project.current!.getPath())}-${major}.${minor}${suffix}`;
	};

	const getDeployLocation = () => {
		const normalizedLocation = Paths.normalize(location).replace(/\/+$/, '');
		if (Paths.getFileName(normalizedLocation) === getDeployName()) {
			return normalizedLocation.slice(0, normalizedLocation.lastIndexOf('/'));
		}
		return normalizedLocation;
	};

	const getPathProject = () => {
		return Paths.join(getDeployLocation(), getDeployName());
	};

	const deploy = async () => {
		dispatch(setLoading(true));
		const targetOS = OS_KINDS[targetOSIndex];
		const outputPath = getPathProject();
		const localAppPath =
			exportType === EXPORT_TYPE.APPLICATION
				? targetOS === OS_KIND.DARWIN
					? Paths.join('Game.app', 'Contents', Paths.RESOURCES_DARWIN, Paths.APP)
					: Paths.join(Paths.RESOURCES, Paths.APP)
				: null;
		const appPath = localAppPath === null ? outputPath : Paths.join(outputPath, localAppPath);

		let enginePath = '';
		let downloadedTempDir: string | null = null;

		if (exportType === EXPORT_TYPE.APPLICATION && Constants.IS_DESKTOP) {
			const currentOS = await IO.getOS();
			if (targetOS !== currentOS) {
				IO.onDownloadDeployEngineProgress((percent, received) => {
					dispatch(
						setLoadingBar({
							percent: percent !== null ? Math.round(percent * 0.2) : 0,
							label:
								percent !== null
									? `Downloading game for ${targetOS}... ${percent}%`
									: `Downloading game for ${targetOS}... ${(received / 1024 / 1024).toFixed(1)} MB`,
						}),
					);
				});
				const result = await IO.downloadDeployEngine(targetOS);
				IO.removeListeners('download-deploy-engine-progress');
				enginePath = result.enginePath;
				downloadedTempDir = result.tempDir;
			} else {
				enginePath = await IO.getEngineFolder();
			}
		}

		dispatch(setLoadingBar({ percent: 20, label: 'Copy dependencies...' }));
		await createFolder(outputPath);
		await copyDependencies(outputPath, appPath, localAppPath, enginePath);
		dispatch(setLoadingBar({ percent: 30, label: 'Copy project...' }));
		await copyAllProject(appPath);
		dispatch(setLoadingBar({ percent: 40, label: 'Copying BR...' }));
		await copyBRDLC(appPath);
		dispatch(setLoadingBar({ percent: 80, label: 'Cleaning useless content...' }));
		await removeUselessContent(appPath);
		dispatch(setLoadingBar({ percent: 100, label: 'Finished!' }));

		if (downloadedTempDir) {
			await IO.removeFolder(downloadedTempDir);
		}

		try {
			if (Constants.IS_DESKTOP) {
				const needsTarGz =
					exportType === EXPORT_TYPE.APPLICATION &&
					(targetOS === OS_KIND.LINUX || targetOS === OS_KIND.DARWIN);
				if (needsTarGz) {
					dispatch(setLoadingBar({ percent: 100, label: 'Packaging as tar.gz...' }));
					const executables =
						targetOS === OS_KIND.LINUX ? ['Game', 'RPG Paper Maker.bin', 'chrome_crashpad_handler'] : [];
					await IO.createTarGz(outputPath, executables);
					await IO.removeFolder(outputPath);
					await IO.openFolder(getDeployLocation());
				} else {
					await IO.openFolder(outputPath);
				}
			} else {
				try {
					await exportFolder(outputPath);
				} finally {
					await removeFolder(outputPath);
				}
			}
			Project.current!.settings.lastMajorVersion = major;
			Project.current!.settings.lastMinorVersion = minor;
			await Project.current!.settings.save();
			setIsOpen(false);
		} finally {
			dispatch(setLoading(false));
			dispatch(setLoadingBar(null));
		}
	};

	const copyDependencies = async (path: string, appPath: string, localAppPath: string | null, enginePath: string) => {
		if (exportType === EXPORT_TYPE.APPLICATION) {
			if (Constants.IS_DESKTOP) {
				await IO.copyAndExclude(enginePath, path, Paths.join(enginePath, localAppPath!));
				await removeFile(Paths.join(path, 'unins000.exe'));
				await removeFile(Paths.join(path, 'unins000.dat'));
				let extension = '';
				switch (OS_KINDS[targetOSIndex]) {
					case OS_KIND.WIN32:
						extension = '.exe';
						break;
					case OS_KIND.DARWIN:
						extension = '.app';
						break;
					default:
						break;
				}
				await IO.renameFile(path, `RPG Paper Maker${extension}`, `Game${extension}`);
				const launchPath = Paths.join(path, 'launch.sh');
				if (await checkFileExists(launchPath)) {
					await removeFile(launchPath);
				}
			}
			await createFolder(appPath);
			await copyPublicDeploy(appPath, 'main.js');
			await copyPublicDeploy(appPath, 'preload.js');
			await copyPublicDeploy(appPath, 'package.json');
		}
		await copyPublicDeploy(appPath, 'index.html');
	};

	const copyPublicDeploy = async (appPath: string, fileName: string) => {
		await copyPublicFile(Paths.join(Paths.DEPLOY, fileName), Paths.join(appPath, fileName));
	};

	const copyAllProject = async (path: string) => {
		await copyFolder(Project.current!.getPath(), Paths.join(path, Paths.BUILD));
		await copyPublicFolder([Paths.SCRIPTS], Paths.join(path, Paths.BUILD, Paths.SCRIPTS), SCRIPTS_DEPLOY_EXCLUDE);
		await createFile(
			Paths.join(path, Paths.BUILD, Paths.STYLES, Paths.FILE_FONTS_CSS),
			await Project.current!.systems.getStyleCSS(true),
		);
		if (exportType === EXPORT_TYPE.APPLICATION) {
			await copyPublicFile(
				Paths.join(Paths.DEPLOY, 'Platform.js'),
				Paths.join(path, Paths.BUILD, Paths.SCRIPTS, 'Common', 'Platform.js'),
			);
		}
		if (protectData) {
			await createFile(Paths.join(path, '.protect'), '');
		}
	};

	const removeUselessContent = async (path: string) => {
		if (await checkFileExists(Paths.join(path, Paths.BUILD, Paths.FILE_SETTINGS_GAME))) {
			await removeFile(Paths.join(path, Paths.BUILD, Paths.FILE_SETTINGS_GAME));
		}
		await removeFile(Paths.join(path, Paths.BUILD, Paths.FILE_OBJECT_COMMAND_TESTS));
		await removeFile(Paths.join(path, Paths.BUILD, Paths.FILE_TREE_MAPS));
		await removeFile(Paths.join(path, Paths.BUILD, Paths.FILE_GAME_RPMG));
		await removeFile(Paths.join(path, Paths.BUILD, Paths.FILE_FONTS));
		await removeFolder(Paths.join(path, Paths.BUILD, Paths.BACKUPS));
		await removeFolder(Paths.join(path, Paths.BUILD, Paths.TEST));
		await removeFolder(Paths.join(path, Paths.BUILD, Paths.SAVES));
		await createFolder(Paths.join(path, Paths.BUILD, Paths.SAVES));
		await removeFolder(Paths.join(path, Paths.BUILD, Paths.MAPS, Paths.TEMP));
		const maps = await getFolders(Paths.join(path, Paths.BUILD, Paths.MAPS));
		for (const mapFolder of maps) {
			await removeFolder(Paths.join(path, Paths.BUILD, Paths.MAPS, mapFolder, Paths.TEMP));
			await removeFolder(Paths.join(path, Paths.BUILD, Paths.MAPS, mapFolder, Paths.TEMP_UNDO_REDO));
		}
		if (protectData) {
			await removeFolder(Paths.join(path, Paths.BUILD, Paths.PICTURES));
			await removeFolder(Paths.join(path, Paths.BUILD, Paths.SONGS));
			await removeFolder(Paths.join(path, Paths.BUILD, Paths.SHAPES));
		}
	};

	const copyBRDLC = async (path: string) => {
		const promises: Promise<void>[] = [];
		if (protectData) {
			await createFolder(Paths.join(path, Paths.BUILD, Paths.PROTECTED));
		}
		const pictures = Project.current!.pictures.clone();
		await copyBRDLCKind(path, pictures.list, promises, pictures, Paths.FILE_PICTURES, true);
		const songs = Project.current!.songs.clone();
		await copyBRDLCKind(path, songs.list, promises, songs, Paths.FILE_SONGS, true);
		const shapes = Project.current!.shapes.clone();
		await copyBRDLCKind(path, shapes.list, promises, shapes, Paths.FILE_SHAPES, false);
		const videos = Project.current!.videos.clone();
		await copyBRDLCKind(path, new Map([[0, videos.list]]), promises, videos, Paths.FILE_VIDEOS, true, false);
		const fonts = Project.current!.fonts.clone();
		await copyBRDLCKind(path, new Map([[0, fonts.list]]), promises, fonts, Paths.FILE_FONTS, true, false);
		await Promise.all(promises);
	};

	const copyBRDLCKind = async (
		path: string,
		assets: Map<number, Asset[]>,
		promises: Promise<void>[],
		data: Serializable,
		fileName: string,
		isBlob: boolean,
		shouldProtect = true,
	) => {
		for (const list of assets.values()) {
			for (const asset of list) {
				if (protectData && shouldProtect) {
					const base64 = await readFile(asset.getPath(), true);
					if (base64) {
						asset.protectedName = await writeProtectedAsset(
							Paths.join(path, Paths.BUILD, Paths.PROTECTED),
							base64,
						);
					}
				} else {
					if ((asset.isBR || !!asset.dlc) && asset.id >= 1) {
						const src = asset.getPath();
						const dst = Paths.join(path, Paths.BUILD, asset.getPath(true));
						if (Constants.IS_DESKTOP) {
							promises.push(
								IO.checkFileExists(src).then((exists) => {
									if (exists) return IO.copyFile(src, dst);
								}),
							);
						} else {
							promises.push(
								LocalFile.copyPublicFile(src, dst, isBlob)
									.then(() => {
										dispatch(setLoadingBar({ percent: 30, label: `Copying BR (${src}` }));
									})
									.catch(console.error),
							);
						}
						asset.isBR = false;
						asset.dlc = '';
					}
				}
			}
		}
		const json = {};
		data.write(json);
		promises.push(writeJSON(Paths.join(path, Paths.BUILD, fileName), json));
	};

	const handleClickChangeLocation = async () => {
		const newLocation = await IO.openFolderDialog(location);
		if (newLocation) {
			setLocation(newLocation);
		}
	};

	const handleWarningLocationNo = () => {
		setWarningLocationPath(null);
	};

	const handleWarningLocationYes = async () => {
		setWarningLocationPath(null);
		if (needsTarGz) {
			await removeFile(`${getPathProject()}.tar.gz`);
		}
		await removeFolder(getPathProject());
		await deploy();
	};

	const handleAccept = async () => {
		const outputPath = getPathProject();
		const archivePath = `${outputPath}.tar.gz`;
		const existingPath =
			needsTarGz && (await checkFileExists(archivePath))
				? archivePath
				: (await checkFileExists(outputPath))
					? outputPath
					: null;
		if (existingPath) {
			setWarningLocationPath(existingPath);
			return;
		}
		await deploy();
	};

	const handleReject = async () => {
		setIsOpen(false);
	};

	return (
		<>
			<Dialog
				isOpen
				title={`${t('deploy')}...`}
				footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
				onClose={handleReject}
			>
				<Flex column spacedLarge fillWidth fillHeight>
					{Constants.IS_DESKTOP && (
						<Flex spaced centerV>
							<div>{t('location')}:</div>
							<InputText value={location} onChange={setLocation} widthType={INPUT_TYPE_WIDTH.FILL} />
							<Button onClick={handleClickChangeLocation}>...</Button>
						</Flex>
					)}
					<Groupbox title={t('type.export')}>
						<Flex column spacedLarge>
							<RadioGroup selected={exportType} onChange={setExportType}>
								<Flex column spacedLarge>
									<RadioButton value={EXPORT_TYPE.APPLICATION} disabled={!Constants.IS_DESKTOP}>
										{t('deploy.desktop')}
									</RadioButton>
									{Constants.IS_DESKTOP && (
										<>
											<Flex>
												<Flex fillSmallSpace />
												<RadioGroup selected={targetOSIndex} onChange={setTargetOSIndex}>
													<Flex spaced>
														<RadioButton
															value={0}
															disabled={exportType !== EXPORT_TYPE.APPLICATION}
														>
															Windows
														</RadioButton>
														<RadioButton
															value={1}
															disabled={exportType !== EXPORT_TYPE.APPLICATION}
														>
															Linux
														</RadioButton>
														<RadioButton
															value={2}
															disabled={exportType !== EXPORT_TYPE.APPLICATION}
														>
															macOS
														</RadioButton>
													</Flex>
												</RadioGroup>
											</Flex>
											<Flex
												className='textSmallDetail'
												style={{
													visibility:
														exportType === EXPORT_TYPE.APPLICATION &&
														targetOSIndex !== currentOSIndex
															? 'visible'
															: 'hidden',
												}}
											>
												⚠ {t('deploy.internet.required')}
											</Flex>
										</>
									)}
									<RadioButton value={EXPORT_TYPE.WEB}>{t('deploy.web')}</RadioButton>
								</Flex>
							</RadioGroup>
							<Checkbox isChecked={protectData} onChange={setProtectData}>
								{t('protect.data')}
							</Checkbox>
						</Flex>
					</Groupbox>
					<Groupbox title={t('version')}>
						<Flex fillWidth spacedLarge>
							<Flex one spaced>
								<Flex column spaced>
									<div>{t('major')}:</div>
									<InputNumber value={major} onChange={setMajor} widthType={INPUT_TYPE_WIDTH.FILL} />
								</Flex>
							</Flex>
							<Flex one spaced>
								<Flex column spaced>
									<div>{t('minor')}:</div>
									<InputNumber value={minor} onChange={setMinor} widthType={INPUT_TYPE_WIDTH.FILL} />
								</Flex>
							</Flex>
						</Flex>
					</Groupbox>
				</Flex>
			</Dialog>
			<Dialog
				isOpen={warningLocationPath !== null}
				title={t('warning')}
				footer={<FooterNoYes onNo={handleWarningLocationNo} onYes={handleWarningLocationYes} />}
				onClose={handleWarningLocationNo}
			>
				{t('warning.project.exist.overwrite', {
					path: warningLocationPath,
				})}
			</Dialog>
		</>
	);
}

export default DialogDeploy;
