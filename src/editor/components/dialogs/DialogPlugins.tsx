/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { javascript } from '@codemirror/lang-javascript';
import { vscodeDark } from '@uiw/codemirror-theme-vscode';
import CodeMirror from '@uiw/react-codemirror';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AiOutlinePlus } from 'react-icons/ai';
import { useDispatch } from 'react-redux';
import { Constants, INPUT_TYPE_WIDTH, IO, ITERATOR, JSONType, Paths, PLUGIN_TYPE_KIND, Utils } from '../../common';
import {
	checkFileExists,
	copyFolder,
	createFile,
	createFolder,
	exportFolder,
	readFile,
	readPublicFile,
	removeFolder,
	renameFile,
	writeJSON,
} from '../../common/Platform';
import { LocalFile } from '../../core/LocalFile';
import { Node } from '../../core/Node';
import { PluginLayoutNode } from '../../core/PluginLayout';
import { Project } from '../../core/Project';
import { Model } from '../../Editor';
import useStateBool from '../../hooks/useStateBool';
import useStateNumber from '../../hooks/useStateNumber';
import useStateString from '../../hooks/useStateString';
import { showWarning } from '../../store';
import '../../styles/DialogPlugin.css';
import Button from '../Button';
import Checkbox from '../Checkbox';
import Dropdown from '../Dropdown';
import Flex from '../Flex';
import Form, { Label, Value } from '../Form';
import Groupbox from '../Groupbox';
import InputText from '../InputText';
import PanelPluginDetails from '../panels/plugins/PanelPluginDetails';
import Tab from '../Tab';
import TextArea from '../TextArea';
import TooltipInformation from '../TooltipInformation';
import Tree, { TREES_LARGE_MIN_WIDTH, TREES_MIN_WIDTH } from '../Tree';
import Dialog from './Dialog';
import DialogPluginLayout from './DialogPluginLayout';
import FooterCancelSaveClose from './footers/FooterCancelSaveClose';

const HIDDEN_SOURCE_FILES = ['main.js'];
const TOOLBAR_ICON_MIN_SIZE = 16;
const TOOLBAR_ICON_MAX_SIZE = 128;

const getImageSize = (src: string) =>
	new Promise<{ width: number; height: number } | null>((resolve) => {
		const image = new Image();
		image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
		image.onerror = () => resolve(null);
		image.src = src;
	});

const isToolbarIconSizeValid = (size: { width: number; height: number } | null) =>
	!!size && size.width === size.height && size.width >= TOOLBAR_ICON_MIN_SIZE && size.width <= TOOLBAR_ICON_MAX_SIZE;

const isSourceFileVisible = (file: string) => !file.endsWith('.map') && !HIDDEN_SOURCE_FILES.includes(file);

const manifestToTreeMapTag = (manifest: JSONType, foldersID: ITERATOR, filesID: ITERATOR, path: string): Node[] => {
	const nodes: Node[] = [];
	for (const key in manifest) {
		if (key === 'files') {
			nodes.push(
				...(manifest[key] as string[])
					.filter(isSourceFileVisible)
					.map((file) =>
						Node.create(Model.TreeMapTag.create(filesID.i++, file, true, Paths.join(path, file))),
					),
			);
		} else {
			const folder = Node.create(Model.TreeMapTag.create(foldersID.i--, key));
			folder.expanded = false;
			folder.children = manifestToTreeMapTag(
				manifest[key] as JSONType,
				foldersID,
				filesID,
				Paths.join(path, key),
			);
			nodes.push(folder);
		}
	}
	return nodes;
};

const folderToTreeMapTag = async (foldersID: ITERATOR, filesID: ITERATOR, path: string): Promise<Node[]> => {
	const nodes: Node[] = [];
	const folders = await IO.getFolders(path);
	const files = await IO.getFiles(path);
	for (const folder of folders) {
		const tag = Node.create(Model.TreeMapTag.create(foldersID.i--, folder));
		tag.expanded = false;
		tag.children = await folderToTreeMapTag(foldersID, filesID, Paths.join(path, folder));
		nodes.push(tag);
	}
	for (const file of files.filter(isSourceFileVisible)) {
		nodes.push(Node.create(Model.TreeMapTag.create(filesID.i++, file, true, Paths.join(path, file))));
	}
	return nodes;
};

type Props = {
	setIsOpen: (b: boolean) => void;
};

function DialogPlugins({ setIsOpen }: Props) {
	const { t } = useTranslation();

	const importPictureInputRef = useRef<HTMLInputElement>(null);
	const importToolbarIconInputRef = useRef<HTMLInputElement>(null);

	const dispatch = useDispatch();

	const [isLoading, setIsLoading] = useState(false);
	const [plugins, setPlugins] = useState<Node[]>([]);
	const [selectedPlugin, setSelectedPlugin] = useState<Model.Plugin | null>(null);
	const [code, setCode] = useStateString();
	const [triggerUpdate, setTriggerUpdate] = useStateBool();
	const [pictureBase64, setPictureBase64] = useStateString();
	const [showInToolbar, setShowInToolbar] = useStateBool();
	const [toolbarIconBase64, setToolbarIconBase64] = useStateString();
	const [name, setName] = useStateString();
	const [author, setAuthor] = useStateString();
	const [description, setDescription] = useStateString();
	const [version, setVersion] = useStateString();
	const [website, setWebsite] = useStateString();
	const [tutorial, setTutorial] = useStateString();
	const [category, setCategory] = useStateNumber();
	const [defaultParameters, setDefaultParameters] = useState<Node[]>([]);
	const [commands, setCommands] = useState<Node[]>([]);
	const [triggerUpdateParameters, setTriggerUpdateParameters] = useStateBool();
	const [sourceCode, setSourceCode] = useStateString();
	const [isSourceTypeScript, setIsSourceTypeScript] = useStateBool();
	const [autoUpdate, setAutoUpdate] = useStateBool();
	const [folders, setFolders] = useState<Node[]>([]);
	const [triggerNewItem, setTriggerNewItem] = useStateBool();
	const [isDialogLayoutOpen, setIsDialogLayoutOpen] = useState(false);
	const [hasCustomLayout, setHasCustomLayout] = useStateBool();

	const initialize = async () => {
		setIsLoading(true);
		const pathPluginTemp = Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP);
		if (await checkFileExists(pathPluginTemp)) {
			await removeFolder(pathPluginTemp);
		}
		const pathPlugins = Paths.join(Project.current!.getPath(), Paths.PLUGINS);
		if (await checkFileExists(pathPlugins)) {
			await copyFolder(pathPlugins, pathPluginTemp);
		} else {
			await createFolder(pathPlugins);
			await createFolder(pathPluginTemp);
		}
		setPlugins(Node.createList(Project.current!.scripts.plugins, false));
		setIsLoading(false);
	};

	const updateParametersDefaults = (plugin: Model.Plugin) => {
		plugin.parameters.forEach((parameter, index) => {
			parameter.defaultParameter = plugin.defaultParameters[index];
		});
	};

	const handleSelectPlugin = async (node: Node | null) => {
		if (node) {
			const plugin = node.content as Model.Plugin;
			if (plugin.id !== -1) {
				setIsLoading(true);
				if (plugin.code === undefined) {
					const path = Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP, plugin.name);
					await createFolder(path);
					plugin.code = (await readFile(Paths.join(path, Paths.FILE_PLUGIN_CODE))) ?? '';
					if (Constants.IS_DESKTOP) {
						const base64 = await IO.readFile(Paths.join(path, Paths.FILE_PLUGIN_PICTURE), false, true);
						plugin.pictureBase64 = base64 ?? '';
					} else {
						plugin.pictureBase64 =
							(await LocalFile.readFile(Paths.join(path, Paths.FILE_PLUGIN_PICTURE))) ?? '';
					}
				}
				if (plugin.toolbarIconBase64 === undefined) {
					await plugin.loadToolbarIcon(true);
				}
				setCode(plugin.code);
				setName(plugin.name);
				setAuthor(plugin.author);
				setDescription(plugin.description);
				setVersion(plugin.version);
				setWebsite(plugin.website);
				setTutorial(plugin.tutorial);
				setCategory(plugin.category);
				setDefaultParameters(Node.createList(plugin.defaultParameters));
				updateParametersDefaults(plugin);
				setCommands(Node.createList(plugin.commands));
				setAutoUpdate(plugin.autoUpdate);
				setPictureBase64(plugin.pictureBase64);
				setShowInToolbar(plugin.showInToolbar);
				setHasCustomLayout(plugin.layout !== null);
				setToolbarIconBase64(plugin.toolbarIconBase64 ?? '');
				setSelectedPlugin(plugin);
				setIsLoading(false);
			} else {
				setCode(plugin.code ?? '');
				setSelectedPlugin(plugin);
			}
		}
	};

	const handleListUpdated = () => {
		Project.current!.scripts.plugins = Node.createListFromNodes(plugins);
	};

	const handleDeletePlugin = async (node: Node) => {
		await removeFolder(
			Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP, (node.content as Model.Plugin).name),
		);
	};

	const handleOnChangeCode = async (v?: string) => {
		if (selectedPlugin && v !== undefined) {
			selectedPlugin.code = v;
			const path = Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP, selectedPlugin.name);
			await createFile(Paths.join(path, Paths.FILE_PLUGIN_CODE), v);
			selectedPlugin.saved = false;
			setTriggerUpdate((b) => !b);
		}
	};

	const unsavePlugin = () => {
		selectedPlugin!.saved = false;
		setTriggerUpdate((b) => !b);
	};

	const handleClickSelectPicture = () => {
		importPictureInputRef.current?.click();
	};

	const handleImportPictureChange = async () => {
		if (!importPictureInputRef.current) {
			return;
		}
		const file = Array.from(importPictureInputRef.current.files || [])[0];
		if (file) {
			setIsLoading(true);
			const reader = new FileReader();
			reader.readAsDataURL(file);
			reader.onload = async () => {
				selectedPlugin!.pictureBase64 = reader.result as string;
				setPictureBase64(selectedPlugin!.pictureBase64);
				const path = Paths.join(
					Project.current!.getPath(),
					Paths.PLUGINS_TEMP,
					selectedPlugin!.name,
					Paths.FILE_PLUGIN_PICTURE,
				);
				if (Constants.IS_DESKTOP) {
					const arrayBuffer = await file.arrayBuffer();
					const buffer = new Uint8Array(arrayBuffer);
					await IO.createFile(path, buffer);
				} else {
					await LocalFile.createFile(path, selectedPlugin!.pictureBase64);
				}
				unsavePlugin();
				setIsLoading(false);
			};
			reader.onerror = (error) => {
				console.error('Error converting file to Base64:', error);
			};
		}
	};

	const handleChangeShowInToolbar = (b: boolean) => {
		setShowInToolbar(b);
		selectedPlugin!.showInToolbar = b;
		unsavePlugin();
	};

	const handleClickSelectToolbarIcon = () => {
		importToolbarIconInputRef.current?.click();
	};

	const handleImportToolbarIconChange = async () => {
		if (!importToolbarIconInputRef.current) {
			return;
		}
		const file = Array.from(importToolbarIconInputRef.current.files || [])[0];
		importToolbarIconInputRef.current.value = '';
		if (!file) {
			return;
		}
		setIsLoading(true);
		const buffer = new Uint8Array(await file.arrayBuffer());
		const base64 = `data:image/png;base64,${Utils.uint8ArrayToBase64(buffer)}`;
		if (!file.name.toLowerCase().endsWith('.png') || !isToolbarIconSizeValid(await getImageSize(base64))) {
			setIsLoading(false);
			dispatch(
				showWarning(
					t('plugin.toolbar.icon.invalid', { min: TOOLBAR_ICON_MIN_SIZE, max: TOOLBAR_ICON_MAX_SIZE }),
				),
			);
			return;
		}
		const path = selectedPlugin!.getPathToolbarIcon(true);
		if (Constants.IS_DESKTOP) {
			await IO.createFile(path, buffer);
		} else {
			await LocalFile.createFile(path, base64);
		}
		selectedPlugin!.toolbarIconBase64 = base64;
		setToolbarIconBase64(base64);
		unsavePlugin();
		setIsLoading(false);
	};

	const handleChangeName = async (s: string) => {
		if (s.length === 0 || Project.current!.scripts.plugins.some((p) => p.name === s)) {
			return;
		}
		setName(s);
		const previousName = selectedPlugin!.name;
		selectedPlugin!.name = s;
		await renameFile(Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP), previousName, s);
		unsavePlugin();
	};

	const handleChangeAuthor = (s: string) => {
		setAuthor(s);
		selectedPlugin!.author = s;
		unsavePlugin();
	};

	const handleChangeDescription = (s: string) => {
		setDescription(s);
		selectedPlugin!.description = s;
		unsavePlugin();
	};

	const handleChangeVersion = (s: string) => {
		setVersion(s);
		selectedPlugin!.version = s;
		unsavePlugin();
	};

	const handleChangeWebsite = (s: string) => {
		setWebsite(s);
		selectedPlugin!.website = s;
		unsavePlugin();
	};

	const handleChangeTutorial = (s: string) => {
		setTutorial(s);
		selectedPlugin!.tutorial = s;
		unsavePlugin();
	};

	const handleChangeCategory = (id: number) => {
		setCategory(id);
		selectedPlugin!.category = id;
		unsavePlugin();
	};

	const handleDefaultParametersUpdated = () => {
		selectedPlugin!.defaultParameters = Node.createListFromNodes(defaultParameters);
		selectedPlugin!.parameters = selectedPlugin!.defaultParameters.map(
			(parameter) => parameter.clone() as Model.PluginParameter,
		);
		setTriggerUpdateParameters((b) => !b);
		updateParametersDefaults(selectedPlugin!);
		unsavePlugin();
	};

	const handleAcceptLayout = (layout: PluginLayoutNode[] | null) => {
		selectedPlugin!.layout = layout;
		setHasCustomLayout(layout !== null);
		setTriggerUpdateParameters((b) => !b);
		unsavePlugin();
	};

	const handleCommandsUpdated = () => {
		selectedPlugin!.commands = Node.createListFromNodes(commands);
		unsavePlugin();
	};

	const handleChangeAutoUpdate = (b: boolean) => {
		setAutoUpdate(b);
		selectedPlugin!.autoUpdate = b;
		unsavePlugin();
	};

	const handleClickCheckUpdate = async () => {
		setIsLoading(true);
		const plugin = selectedPlugin!;
		if (!plugin.saved) {
			const json = {} as JSONType;
			plugin.writeDetails(json);
			await writeJSON(Paths.join(plugin.getFolderPath(true), Paths.FILE_PLUGIN_DETAILS), json);
		}
		if (await plugin.checkUpdate(undefined, true)) {
			await handleSelectPlugin(Node.create(plugin));
			setTriggerUpdateParameters((b) => !b);
			unsavePlugin();
		}
		setIsLoading(false);
	};

	const handleClickExport = async () => {
		setIsLoading(true);
		await exportFolder(Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP, selectedPlugin!.name));
		setIsLoading(false);
	};

	const handleSelectSourceCode = async (node: Node | null) => {
		if (node) {
			const tag = node.content as Model.TreeMapTag;
			if (tag.path) {
				setIsSourceTypeScript(tag.path.endsWith('.ts'));
				setSourceCode(
					Constants.IS_DESKTOP
						? (((await IO.readFile(tag.path)) as string) ?? '')
						: await readPublicFile(tag.path),
				);
				return;
			}
		}
		setSourceCode('');
	};

	const handleCancel = async () => {
		setIsLoading(true);
		await removeFolder(Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP));
		await Project.current!.scripts.load();
		setIsLoading(false);
		setIsOpen(false);
	};

	const save = async () => {
		for (const plugin of Project.current!.scripts.plugins) {
			if (plugin.showInToolbar) {
				if (plugin.toolbarIconBase64 === undefined) {
					await plugin.loadToolbarIcon(true);
				}
				if (!plugin.toolbarIconBase64) {
					dispatch(showWarning(t('plugin.toolbar.icon.required', { name: plugin.name })));
					return false;
				}
			}
		}
		for (const plugin of Project.current!.scripts.plugins) {
			if (!plugin.saved) {
				const json = {} as JSONType;
				plugin.writeDetails(json);
				const path = Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP, plugin.name);
				await createFolder(path);
				await writeJSON(Paths.join(path, Paths.FILE_PLUGIN_DETAILS), json);
			}
		}
		await removeFolder(Paths.join(Project.current!.getPath(), Paths.PLUGINS));
		await copyFolder(
			Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP),
			Paths.join(Project.current!.getPath(), Paths.PLUGINS),
		);
		await Project.current!.scripts.save();
		Project.current!.scripts.plugins.forEach((plugin) => {
			plugin.saved = true;
		});
		return true;
	};

	const handleSave = async () => {
		setIsLoading(true);
		await save();
		setTriggerUpdate((b) => !b);
		setIsLoading(false);
	};

	const handleSaveAndClose = async () => {
		setIsLoading(true);
		if (!(await save())) {
			setIsLoading(false);
			return;
		}
		await removeFolder(Paths.join(Project.current!.getPath(), Paths.PLUGINS_TEMP));
		setIsLoading(false);
		setIsOpen(false);
	};

	useEffect(() => {
		if (Constants.IS_DESKTOP) {
			(async () => {
				const nodes = [
					Node.create(
						Model.TreeMapTag.create(-1, 'Scripts'),
						await folderToTreeMapTag({ i: -2 }, { i: 1 }, Paths.join(Paths.DIST, 'Scripts')),
					),
				];
				setFolders(nodes);
			})().catch(console.error);
		} else {
			setFolders([
				Node.create(
					Model.TreeMapTag.create(-1, 'Scripts'),
					manifestToTreeMapTag(LocalFile.manifest.Scripts as JSONType, { i: -2 }, { i: 1 }, '/Scripts'),
				),
			]);
		}
		const viewport = Utils.getViewport();
		const handleSaveShortcut = async (event: KeyboardEvent) => {
			if (Utils.getViewport() !== viewport) {
				return;
			}
			if ((event.ctrlKey || event.metaKey) && event.key === 's') {
				event.preventDefault();
				await handleSave();
			}
		};
		document.addEventListener('keydown', handleSaveShortcut);
		return () => {
			document.removeEventListener('keydown', handleSaveShortcut);
		};
	}, []);

	useLayoutEffect(() => {
		initialize().catch(console.error);
	}, []);

	const getPluginsContent = () => (
		<Flex columnMobile key={0} spacedLarge fillWidth fillHeight>
			<Flex>
				<Tree
					constructorType={Model.Plugin}
					list={plugins}
					width={TREES_MIN_WIDTH}
					onSelectedItem={handleSelectPlugin}
					onListUpdated={handleListUpdated}
					onDeleteItem={handleDeletePlugin}
					triggerUpdate={triggerUpdate}
					triggerNewItem={triggerNewItem}
					scrollable
					applyDefault
					canBeEmpty
					cannotUpdateListSize
				/>
			</Flex>
			<Flex one>
				{selectedPlugin && selectedPlugin.id !== -1 ? (
					<Flex column spacedLarge fillWidth>
						<Tab
							titles={Model.Base.mapListIndex([t('details'), t('code'), t('edit'), t('export')])}
							contents={[
								getPluginsDetailsContent(),
								getPluginsDetailsCode(),
								getPluginsDetailsEdit(),
								getPluginsDetailsExport(),
							]}
							padding
							scrollableContent
							lazyLoadingContent
							hideScroll
						/>
						{(selectedPlugin.type === PLUGIN_TYPE_KIND.ONLINE ||
							(selectedPlugin.type === PLUGIN_TYPE_KIND.DLC && Constants.IS_DESKTOP)) && (
							<Flex spacedLarge>
								<Flex one />
								<Checkbox isChecked={autoUpdate} onChange={handleChangeAutoUpdate}>
									{t('auto.update')}
								</Checkbox>
								<Button onClick={handleClickCheckUpdate}>{t('check.update')}</Button>
							</Flex>
						)}
					</Flex>
				) : (
					<Flex one centerV centerH>
						<Button big icon={<AiOutlinePlus />} onClick={() => setTriggerNewItem((b) => !b)}>
							{t('add.new.plugin')}
						</Button>
					</Flex>
				)}
			</Flex>
		</Flex>
	);

	const getPluginsDetailsContent = () => (
		<Flex key={0} column spacedLarge fillWidth fillHeight>
			<PanelPluginDetails
				plugin={selectedPlugin}
				triggerUpdateParameters={triggerUpdateParameters}
				onParametersUpdated={unsavePlugin}
			/>
		</Flex>
	);

	const getPluginsDetailsCode = () => (
		<Flex key={1} column spacedLarge fillWidth fillHeight>
			<Flex one zeroWidth>
				<Flex column one>
					<Flex one zeroHeight>
						<CodeMirror
							value={code}
							onChange={handleOnChangeCode}
							theme={vscodeDark}
							extensions={[javascript({ jsx: true })]}
						/>
					</Flex>
				</Flex>
			</Flex>
		</Flex>
	);

	const getPluginsDetailsEdit = () => {
		return (
			<Flex key={2} column spacedLarge fillWidth fillHeight>
				<Form>
					<Label>{t('picture')}</Label>
					<Value>
						<Flex column spacedLarge>
							{pictureBase64 && <img src={pictureBase64} className='pluginPicture' alt='plugin' />}
							<Button onClick={handleClickSelectPicture}>{t('select')}...</Button>
							<input
								ref={importPictureInputRef}
								type='file'
								hidden
								onChange={handleImportPictureChange}
								accept='.png'
							/>
						</Flex>
					</Value>
					<Label>{t('toolbar')}</Label>
					<Value>
						<Checkbox isChecked={showInToolbar} onChange={handleChangeShowInToolbar}>
							{t('show.in.toolbar')}
						</Checkbox>
					</Value>
					<Label disabled={!showInToolbar}>
						<Flex spaced centerV>
							{t('toolbar.icon')}
							<TooltipInformation
								text={t('tooltip.toolbar.icon', {
									min: TOOLBAR_ICON_MIN_SIZE,
									max: TOOLBAR_ICON_MAX_SIZE,
								})}
								disabled={!showInToolbar}
							/>
						</Flex>
					</Label>
					<Value>
						<Flex spacedLarge centerV>
							{toolbarIconBase64 && (
								<span
									className='pluginToolbarIcon'
									style={{
										maskImage: `url("${toolbarIconBase64}")`,
										WebkitMaskImage: `url("${toolbarIconBase64}")`,
									}}
								/>
							)}
							<Button onClick={handleClickSelectToolbarIcon} disabled={!showInToolbar}>
								{t('select')}...
							</Button>
							<input
								ref={importToolbarIconInputRef}
								type='file'
								hidden
								onChange={handleImportToolbarIconChange}
								accept='.png'
							/>
						</Flex>
					</Value>
					<Label>{t('name')}</Label>
					<Value>
						<InputText
							value={name}
							onChange={handleChangeName}
							widthType={INPUT_TYPE_WIDTH.FILL}
							isAsyncChange
						/>
					</Value>
					<Label>{t('author')}</Label>
					<Value>
						<InputText value={author} onChange={handleChangeAuthor} widthType={INPUT_TYPE_WIDTH.FILL} />
					</Value>
					<Label>{t('description')}</Label>
					<Value>
						<TextArea text={description} onChange={handleChangeDescription} />
					</Value>
					<Label>{t('version')}</Label>
					<Value>
						<InputText value={version} onChange={handleChangeVersion} widthType={INPUT_TYPE_WIDTH.FILL} />
					</Value>
					<Label>{t('website')}</Label>
					<Value>
						<InputText value={website} onChange={handleChangeWebsite} widthType={INPUT_TYPE_WIDTH.FILL} />
					</Value>
					<Label>{t('tutorial')}</Label>
					<Value>
						<InputText value={tutorial} onChange={handleChangeTutorial} widthType={INPUT_TYPE_WIDTH.FILL} />
					</Value>
					<Label>{t('category')}</Label>
					<Value>
						<Dropdown
							selectedID={category}
							onChange={handleChangeCategory}
							options={Model.Base.PLUGIN_CATEGORY_OPTIONS}
							translateOptions
						/>
					</Value>
				</Form>
				<Flex one>
					<Groupbox title={t('parameters')} fillWidth>
						<Flex column spaced fillWidth fillHeight>
							<Tree
								constructorType={Model.PluginDefaultParameter}
								list={defaultParameters}
								onListUpdated={handleDefaultParametersUpdated}
								byIndex
								doNotShowID
								cannotUpdateListSize
								canBeEmpty
							/>
							<Flex spaced centerV>
								<Button
									onClick={() => setIsDialogLayoutOpen(true)}
									disabled={defaultParameters.length === 0}
								>
									{t('edit.layout')}...
								</Button>
								<span className='textSmallDetail'>
									{hasCustomLayout ? t('custom.layout') : t('default.layout')}
								</span>
							</Flex>
						</Flex>
					</Groupbox>
				</Flex>
				<Flex one>
					<Groupbox title={t('commands')} fillWidth>
						<Tree
							constructorType={Model.PluginCommand}
							list={commands}
							onListUpdated={handleCommandsUpdated}
							cannotUpdateListSize
							canBeEmpty
						/>
					</Groupbox>
				</Flex>
			</Flex>
		);
	};

	const getPluginsDetailsExport = () => (
		<Flex key={3} column spacedLarge fillWidth fillHeight>
			<b>{t('export.this.plugin.locally')}:</b>
			<Flex>
				<Button onClick={handleClickExport}>{t('export')}...</Button>
			</Flex>
			<b>{t('export.to.online.database')}:</b>
			<a
				href={'https://github.com/RPG-Paper-Maker/RPG-Paper-Maker/wiki/Online-plugins-submission'}
				target='_blank'
				rel='noreferrer'
			>
				https://github.com/RPG-Paper-Maker/RPG-Paper-Maker/wiki/Online-plugins-submission
			</a>
		</Flex>
	);

	const getPluginsSourceCode = () => (
		<Flex columnMobile key={1} spacedLarge fillWidth fillHeight>
			<Flex>
				<Tree
					constructorType={Model.TreeMapTag}
					list={folders}
					width={TREES_LARGE_MIN_WIDTH}
					onSelectedItem={handleSelectSourceCode}
					scrollable
					cannotAdd
					cannotDelete
					cannotDragDrop
					cannotEdit
				/>
			</Flex>
			<Flex one scrollable>
				{sourceCode && (
					<Flex one zeroWidth>
						<Flex column one>
							<Flex one zeroHeight>
								<CodeMirror
									value={sourceCode}
									theme={vscodeDark}
									extensions={[javascript(isSourceTypeScript ? { typescript: true } : { jsx: true })]}
									readOnly
								/>
							</Flex>
						</Flex>
					</Flex>
				)}
			</Flex>
		</Flex>
	);

	return (
		<Dialog
			title={`${t('plugins.manager')}...`}
			isOpen
			footer={
				<FooterCancelSaveClose
					onCancel={handleCancel}
					onSave={handleSave}
					onSaveAndClose={handleSaveAndClose}
				/>
			}
			onClose={handleCancel}
			initialWidth={window.innerWidth <= 1000 ? '100%' : 'calc(100% - 50px)'}
			initialHeight='calc(100% - 50px)'
			isLoading={isLoading}
		>
			<Tab
				titles={Model.Base.mapListIndex(['Plugins', 'Source code'])}
				contents={[getPluginsContent(), getPluginsSourceCode()]}
				padding
				lazyLoadingContent
				hideScroll
			/>
			{isDialogLayoutOpen && selectedPlugin && (
				<DialogPluginLayout
					plugin={selectedPlugin}
					setIsOpen={setIsDialogLayoutOpen}
					onAccept={handleAcceptLayout}
				/>
			)}
		</Dialog>
	);
}

export default DialogPlugins;
