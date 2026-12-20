/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FaPlug } from 'react-icons/fa';
import { MdOutlineWifiOff } from 'react-icons/md';
import { useDispatch } from 'react-redux';
import {
	Constants,
	INPUT_TYPE_WIDTH,
	IO,
	JSONType,
	Paths,
	PLUGIN_TYPE_KIND,
	PluginsManifestType,
	Utils,
} from '../../../common';
import {
	createFile,
	createFolder,
	loadZip,
	readFile,
	readJSON,
	readOnlineFile,
	readOnlineFileArrayBuffer,
} from '../../../common/Platform';

import { Project } from '../../../core/Project';
import { Model } from '../../../Editor';
import useStateNumber from '../../../hooks/useStateNumber';
import useStateString from '../../../hooks/useStateString';
import { showWarning } from '../../../store';
import Button from '../../Button';
import Flex from '../../Flex';
import Form, { Label, Value } from '../../Form';
import InputText from '../../InputText';
import Loader from '../../Loader';
import PanelPluginDetails from '../../panels/plugins/PanelPluginDetails';
import Tab from '../../Tab';
import Dialog from '../Dialog';
import FooterCancelOK from '../footers/FooterCancelOK';
import '../../../styles/DialogPlugin.css';

type Props = {
	setIsOpen: (b: boolean) => void;
	model: Model.Base;
	isNew: boolean;
	onAccept: () => void;
	onReject?: () => void;
};

function DialogPlugin({ setIsOpen, model, isNew, onAccept, onReject }: Props) {
	const plugin = model as Model.Plugin;

	const { t } = useTranslation();

	const importFileInputRef = useRef<HTMLInputElement>(null);

	const [isLoading, setIsLoading] = useState(false);
	const [type, setType] = useStateNumber();
	const [name, setName] = useStateString();
	const [importFile, setImportFile] = useState<File>();
	const [importFolder, setImportFolder] = useState<string>();
	const [plugins, setPlugins] = useState<Model.Plugin[]>([]);
	const [pluginsWithPicture, setPluginsWithPicture] = useState<Set<string>>(new Set());
	const [loadingPlugins, setLoadingPlugins] = useState(true);
	const [allPluginsJSON, setAllPluginsJSON] = useState<JSONType[][]>([]);
	const [loadingPlugin, setLoadingPlugin] = useState(false);
	const [selectedPlugin, setSelectedPlugin] = useState<Model.Plugin | null>(null);
	const [connexionIssue, setConnexionIssue] = useState(false);

	const dispatch = useDispatch();

	const pluginOnlineDisabled = useMemo(
		() => connexionIssue || loadingPlugin || loadingPlugins || type !== PLUGIN_TYPE_KIND.ONLINE,
		[connexionIssue, loadingPlugin, loadingPlugins, type],
	);

	const initialize = () => {
		setType(PLUGIN_TYPE_KIND.ONLINE);
		setName('');
		setImportFile(undefined);
		setImportFolder(undefined);
		setSelectedPlugin(null);
		setConnexionIssue(false);
		setLoadingPlugins(true);
		loadOnlinePlugins().catch(console.error);
	};

	const handleChangeName = (name: string) => {
		setName(Utils.sanitizeFilename(name));
	};

	const handleClickImport = async () => {
		if (Constants.IS_DESKTOP) {
			setImportFolder(await IO.openFolderDialog());
		} else {
			importFileInputRef.current?.click();
		}
	};

	const handleImportFileChange = async () => {
		if (!importFileInputRef.current) {
			return;
		}
		setImportFile(Array.from(importFileInputRef.current.files || [])[0]);
		importFileInputRef.current.value = '';
	};

	const loadOnlinePlugins = async () => {
		const manifest = await Model.Plugin.getManifest();
		if (manifest) {
			setAllPluginsJSON(manifest);
			setLoadingPlugins(false);
		} else {
			setConnexionIssue(true);
			setSelectedPlugin(null);
		}
	};

	const handleSelectPlugin = async (plugin: Model.Plugin) => {
		if (!pluginOnlineDisabled) {
			if (plugin.description === undefined) {
				setSelectedPlugin(null);
				setLoadingPlugin(true);
				const file = await readOnlineFile(
					Model.Plugin.getGitURL(Paths.join(plugin.name, Paths.FILE_PLUGIN_DETAILS)),
				);
				if (file) {
					const json: JSONType = JSON.parse(file);
					plugin.readDetails(json);
					plugin.parameters.forEach((parameter, index) => {
						parameter.defaultParameter = plugin.defaultParameters[index];
					});
					const picture = await readOnlineFileArrayBuffer(
						Model.Plugin.getGitURL(Paths.join(plugin.name, Paths.FILE_PLUGIN_PICTURE)),
					);
					if (picture) {
						plugin.pictureBase64 = `data:image/png;base64,${Utils.uint8ArrayToBase64(
							new Uint8Array(picture),
						)}`;
					}
					setLoadingPlugin(false);
				} else {
					setConnexionIssue(true);
					setSelectedPlugin(null);
					return;
				}
			}
			setSelectedPlugin(plugin);
		}
	};

	const handleOnlineTabChanged = (index: number) => {
		if (!loadingPlugins && allPluginsJSON.length > 0) {
			const manifests = (
				index === 0 ? allPluginsJSON.flat() : allPluginsJSON[index - 1]
			) as PluginsManifestType[];
			setPlugins(manifests.map((json, index) => Model.Plugin.create(index + 1, json.name)));
			setPluginsWithPicture(
				new Set(
					manifests
						.filter((json) => json.files?.includes(Paths.FILE_PLUGIN_PICTURE))
						.map((json) => json.name),
				),
			);
		}
	};

	const handleAccept = async () => {
		switch (type) {
			case PLUGIN_TYPE_KIND.EMPTY: {
				if (name.length === 0) {
					dispatch(showWarning(t('plugin.name.cannot.be.empty')));
					return;
				}
				if (Project.current!.scripts.plugins.some((plugin) => plugin.name === name)) {
					dispatch(showWarning(t('plugin.name.already.exists')));
					return;
				}
				setIsLoading(true);
				plugin.name = name;
				plugin.type = type;
				const pluginFolder = Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP, name);
				if (isNew) {
					await createFolder(pluginFolder);
					plugin.code = `const pluginName = "${plugin.name}";
const inject = Manager.Plugins.inject;

// Start code here`;
					await createFile(Paths.join(pluginFolder, Paths.FILE_PLUGIN_CODE), plugin.code);
					const json = {};
					plugin.write(json);
					await createFile(Paths.join(pluginFolder, Paths.FILE_PLUGIN_DETAILS), JSON.stringify(json));
				}
				const json = {};
				plugin.write(json);
				await createFile(Paths.join(pluginFolder, Paths.FILE_PLUGIN_DETAILS), JSON.stringify(json));
				setIsLoading(false);
				break;
			}
			case PLUGIN_TYPE_KIND.LOCAL: {
				if ((Constants.IS_DESKTOP && !importFolder) || (!Constants.IS_DESKTOP && !importFile)) {
					dispatch(showWarning(t('you.need.select.plugin.import')));
					return;
				}
				const folderName = Constants.IS_DESKTOP
					? Paths.getFileName(importFolder!)
					: importFile!.name.substring(0, importFile!.name.length - 4);
				if (Project.current!.scripts.plugins.some((plugin) => plugin.name === folderName)) {
					dispatch(showWarning(t('plugin.name.already.exists')));
					return;
				}
				setIsLoading(true);
				const path = Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP, folderName);
				if (Constants.IS_DESKTOP) {
					await IO.createFolder(path);
					await IO.copyFolder(importFolder!, path);
				} else {
					await loadZip(importFile!, path);
				}
				plugin.code = (await readFile(Paths.join(path, Paths.FILE_PLUGIN_CODE))) ?? '';
				plugin.type = type;
				const json = await readJSON(Paths.join(path, Paths.FILE_PLUGIN_DETAILS));
				if (json) {
					plugin.readDetails(json);
				}
				setIsLoading(false);
				break;
			}
			case PLUGIN_TYPE_KIND.ONLINE: {
				if (selectedPlugin) {
					if (Project.current!.scripts.plugins.some((plugin) => plugin.name === selectedPlugin.name)) {
						dispatch(showWarning(t('plugin.name.already.exists')));
						return;
					}
					setIsLoading(true);
					const id = plugin.id;
					plugin.copy(selectedPlugin);
					plugin.id = id;
					plugin.type = type;
					plugin.code =
						(await readOnlineFile(
							Model.Plugin.getGitURL(Paths.join(plugin.name, Paths.FILE_PLUGIN_CODE)),
						)) ?? '';
					plugin.pictureBase64 = selectedPlugin.pictureBase64;
					plugin.checked = true;
					const pluginManifest = allPluginsJSON[plugin.category].find((p) => p.name === plugin.name);
					if (pluginManifest) {
						await Model.Plugin.copyOnlineFolder(
							'',
							plugin.name,
							pluginManifest as PluginsManifestType,
							true,
						);
					}
					setIsLoading(false);
					break;
				} else {
					dispatch(showWarning(t('you.need.select.plugin.import')));
					return;
				}
			}
		}
		plugin.saved = false;
		onAccept();
		setIsOpen(false);
	};

	const handleReject = async () => {
		onReject?.();
		setIsOpen(false);
	};

	useLayoutEffect(() => {
		if (!loadingPlugins) {
			handleOnlineTabChanged(0);
		}
	}, [loadingPlugins]);

	useLayoutEffect(() => {
		initialize();
	}, []);

	const getNewContent = () => (
		<Flex key={0} column spacedLarge fillWidth>
			<Form>
				<Label>{t('name')}</Label>
				<Value>
					<InputText value={name} onChange={handleChangeName} widthType={INPUT_TYPE_WIDTH.FILL} />
				</Value>
			</Form>
		</Flex>
	);

	const getImportContent = () => (
		<Flex key={1} column spacedLarge fillWidth>
			<Flex spaced centerV>
				<Button onClick={handleClickImport}>...</Button>
				<Flex className='textSmallDetail'>{importFile?.name ?? importFolder ?? t('no.plugin.selected')}</Flex>
				<input ref={importFileInputRef} type='file' hidden onChange={handleImportFileChange} accept='.zip' />
			</Flex>
		</Flex>
	);

	const getOnlineContent = () => (
		<Flex key={2} column spacedLarge fillWidth fillHeight>
			{connexionIssue ? (
				<Flex spaced fillWidth fillHeight centerH centerV>
					<MdOutlineWifiOff />
					{t('no.connexion')}
				</Flex>
			) : (
				<>
					<Tab
						titles={Model.Base.mapListIndex([t('all'), t('battle'), t('menus'), t('map'), t('others')])}
						contents={[null, null, null, null, null]}
						disabled={pluginOnlineDisabled}
						onCurrentIndexChanged={handleOnlineTabChanged}
						padding
						scrollableContent
					/>
					<Flex columnMobile spacedLarge fillWidth fillHeight centerH={loadingPlugins}>
						{loadingPlugins ? (
							<Loader isLoading alone />
						) : (
							<>
								<div className='pluginCardsPanel'>
									<div className='pluginCards'>
										{plugins.map((p) => (
											<div
												key={p.id}
												className={Utils.getClassName(
													{
														selected: selectedPlugin?.name === p.name,
														disabled: pluginOnlineDisabled,
													},
													'pluginCard',
												)}
												title={p.name}
												onClick={() => {
													handleSelectPlugin(p).catch(console.error);
												}}
											>
												{pluginsWithPicture.has(p.name) ? (
													<div
														className='pluginCardPicture'
														style={{
															backgroundImage: `url("${Model.Plugin.getGitURL(
																Paths.join(p.name, Paths.FILE_PLUGIN_PICTURE),
															)}")`,
														}}
													/>
												) : (
													<div className='pluginCardPicture'>
														<FaPlug />
													</div>
												)}
												<div className='pluginCardName'>{p.name}</div>
											</div>
										))}
									</div>
								</div>
								{(selectedPlugin || loadingPlugin) && (
									<div className='pluginDetailsPanel'>
										<PanelPluginDetails plugin={selectedPlugin} disabled={pluginOnlineDisabled} />
									</div>
								)}
							</>
						)}
					</Flex>
				</>
			)}
		</Flex>
	);

	return (
		<Dialog
			title={t('add.new.plugin')}
			isOpen
			footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} okText={t('add')} />}
			onClose={handleReject}
			initialWidth={window.innerWidth <= 1200 ? '100%' : '1200px'}
			initialHeight='calc(100% - 50px)'
			isLoading={isLoading}
		>
			<Tab
				titles={Model.Base.mapListIndex([
					t('create.empty'),
					t('import.from.local.plugin'),
					t('add.from.online.plugins.list'),
				])}
				contents={[getNewContent(), getImportContent(), getOnlineContent()]}
				defaultIndex={PLUGIN_TYPE_KIND.ONLINE}
				onCurrentIndexChanged={(index) => setType(index)}
				padding
				scrollableContent
				lazyLoadingContent
				hideScroll
			/>
		</Dialog>
	);
}

export default DialogPlugin;
