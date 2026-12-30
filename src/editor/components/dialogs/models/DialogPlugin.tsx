/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
	copyFolder,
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
	const [dlcPlugins, setDLCPlugins] = useState<Model.Plugin[]>([]);
	const [loadingDLCPlugins, setLoadingDLCPlugins] = useState(true);
	const [selectedDLCPlugin, setSelectedDLCPlugin] = useState<Model.Plugin | null>(null);
	const [dlcTabIndex, setDLCTabIndex] = useStateNumber();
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
		loadDLCPlugins().catch(console.error);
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

	const loadDLCPlugins = async () => {
		setSelectedDLCPlugin(null);
		setLoadingDLCPlugins(true);
		try {
			setDLCPlugins(await Model.Plugin.getDLCPlugins());
		} finally {
			setLoadingDLCPlugins(false);
		}
	};

	const handleDLCTabChanged = (index: number) => {
		setDLCTabIndex(index);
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
			case PLUGIN_TYPE_KIND.DLC: {
				if (!selectedDLCPlugin) {
					dispatch(showWarning(t('you.need.select.plugin.import')));
					return;
				}
				if (Project.current!.scripts.plugins.some((plugin) => plugin.name === selectedDLCPlugin.name)) {
					dispatch(showWarning(t('plugin.name.already.exists')));
					return;
				}
				setIsLoading(true);
				const id = plugin.id;
				plugin.copy(selectedDLCPlugin);
				plugin.id = id;
				plugin.checked = true;
				plugin.pictureBase64 = selectedDLCPlugin.pictureBase64;
				const path = plugin.getFolderPath(true);
				await copyFolder(Model.Plugin.getDLCPluginPath(plugin.dlc, plugin.name), path);
				plugin.code = (await readFile(Paths.join(path, Paths.FILE_PLUGIN_CODE))) ?? '';
				setIsLoading(false);
				break;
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

	const getCategoryTitles = () => Model.Base.mapListIndex([t('all'), t('battle'), t('menus'), t('map'), t('others')]);

	const getPluginCards = (
		list: Model.Plugin[],
		selected: Model.Plugin | null,
		disabled: boolean,
		getPicture: (plugin: Model.Plugin) => string,
		onSelect: (plugin: Model.Plugin) => void,
	): ReactNode => (
		<div className='pluginCardsPanel'>
			<div className='pluginCards'>
				{list.map((p) => {
					const picture = getPicture(p);
					return (
						<div
							key={p.id}
							className={Utils.getClassName(
								{ selected: selected?.name === p.name && selected.dlc === p.dlc, disabled },
								'pluginCard',
							)}
							title={p.dlc ? `[${p.dlc}] ${p.name}` : p.name}
							onClick={() => onSelect(p)}
						>
							{picture ? (
								<div className='pluginCardPicture' style={{ backgroundImage: `url("${picture}")` }} />
							) : (
								<div className='pluginCardPicture'>
									<FaPlug />
								</div>
							)}
							<div className='pluginCardName'>{p.name}</div>
						</div>
					);
				})}
			</div>
		</div>
	);

	const getDLCContent = () => (
		<Flex key={3} column spacedLarge fillWidth fillHeight>
			{loadingDLCPlugins ? (
				<Flex fillWidth fillHeight centerH>
					<Loader isLoading alone />
				</Flex>
			) : dlcPlugins.length === 0 ? (
				<Flex spaced fillWidth fillHeight centerH centerV>
					<FaPlug />
					{t('no.dlc.plugins')}
				</Flex>
			) : (
				<>
					<Tab
						titles={getCategoryTitles()}
						contents={[null, null, null, null, null]}
						onCurrentIndexChanged={handleDLCTabChanged}
						padding
						scrollableContent
					/>
					<Flex columnMobile spacedLarge fillWidth fillHeight>
						{getPluginCards(
							dlcPlugins.filter((p) => dlcTabIndex === 0 || p.category === dlcTabIndex - 1),
							selectedDLCPlugin,
							false,
							(p) => p.pictureBase64,
							setSelectedDLCPlugin,
						)}
						{selectedDLCPlugin && (
							<div className='pluginDetailsPanel'>
								<PanelPluginDetails plugin={selectedDLCPlugin} />
							</div>
						)}
					</Flex>
				</>
			)}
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
						titles={getCategoryTitles()}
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
								{getPluginCards(
									plugins,
									selectedPlugin,
									pluginOnlineDisabled,
									(p) =>
										pluginsWithPicture.has(p.name)
											? Model.Plugin.getGitURL(Paths.join(p.name, Paths.FILE_PLUGIN_PICTURE))
											: '',
									(p) => {
										handleSelectPlugin(p).catch(console.error);
									},
								)}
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
					...(Constants.IS_DESKTOP ? [t('add.from.dlcs')] : []),
				])}
				contents={[
					getNewContent(),
					getImportContent(),
					getOnlineContent(),
					...(Constants.IS_DESKTOP ? [getDLCContent()] : []),
				]}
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
