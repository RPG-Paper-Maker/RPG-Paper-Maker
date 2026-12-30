/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { DragEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FaAngleDoubleLeft } from 'react-icons/fa';
import { useDispatch } from 'react-redux';
import { BUTTON_TYPE, Constants, DYNAMIC_VALUE_OPTIONS_TYPE, INPUT_TYPE_WIDTH, IO, Paths } from '../../common';
import { checkFileExists, getAllFilesFromFolder, getFiles, removeFile } from '../../common/Platform';
import { DynamicValue } from '../../core/DynamicValue';
import { ImportFile } from '../../core/GLTFPacker';
import { LocalFile } from '../../core/LocalFile';
import { Node } from '../../core/Node';
import { Project } from '../../core/Project';
import { Manager, Model } from '../../Editor';
import { showWarning, triggerDLCs } from '../../store';
import '../../styles/PanelAssetsPreviewer.css';
import Button from '../Button';
import Checkbox from '../Checkbox';
import DynamicValueSelector from '../DynamicValueSelector';
import Flex from '../Flex';
import Tree, { TREES_LARGE_MIN_WIDTH } from '../Tree';

const splitFileName = (name: string): [string, string] => {
	const index = name.lastIndexOf('.');
	return index > 0 ? [name.substring(0, index), name.substring(index)] : [name, ''];
};

const readProjectFileBytes = async (path: string): Promise<Uint8Array> => {
	if (Constants.IS_DESKTOP) {
		const dataUri = (await IO.readFile(path, false, true)) as string | null;
		if (!dataUri) {
			return new Uint8Array();
		}
		const binary = atob(dataUri.substring(dataUri.indexOf(',') + 1));
		const bytes = new Uint8Array(binary.length);
		for (let i = 0; i < binary.length; i++) {
			bytes[i] = binary.charCodeAt(i);
		}
		return bytes;
	}
	return new Uint8Array(await (await LocalFile.readBase64File(path)).arrayBuffer());
};

const isSameContent = async (path: string, file: File): Promise<boolean> => {
	if (Constants.IS_DESKTOP && (await IO.getFileSize(path)) !== file.size) {
		return false;
	}
	const existing = await readProjectFileBytes(path);
	if (existing.byteLength !== file.size) {
		return false;
	}
	const incoming = new Uint8Array(await file.arrayBuffer());
	for (let i = 0; i < incoming.byteLength; i++) {
		if (incoming[i] !== existing[i]) {
			return false;
		}
	}
	return true;
};

const readEntryFiles = async (entry: FileSystemEntry): Promise<ImportFile[]> => {
	if (entry.isFile) {
		const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
		return [{ file, path: entry.fullPath.replace(/^\/+/, '') }];
	}
	if (entry.isDirectory) {
		const reader = (entry as FileSystemDirectoryEntry).createReader();
		const entries: FileSystemEntry[] = [];
		let batch: FileSystemEntry[];
		do {
			batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
			entries.push(...batch);
		} while (batch.length > 0);
		const files: ImportFile[] = [];
		for (const child of entries) {
			files.push(...(await readEntryFiles(child)));
		}
		return files;
	}
	return [];
};

type Props = {
	constructorType?: typeof Model.Base;
	assetID?: number;
	dynamicValueID?: DynamicValue;
	list: Node[];
	itemsAvailable?: Node[];
	setItemsAvailable?: (nodes: Node[]) => void;
	selectedItem: Model.Base | null;
	isSelectedLeftList?: boolean;
	setIsSelectedLeftList?: (b: boolean) => void;
	isInitiating: boolean;
	setIsInitiating: (b: boolean) => void;
	onChangeSelectedItem: (node: Node | null) => void;
	getFolder?: (isBR: boolean, dlc?: string) => string;
	callBackCreateAsset?: (id: number, name: string, isBR?: boolean, dlc?: string) => Model.Asset;
	onAssetAdded?: (asset: Model.Base) => void | Promise<void>;
	onListUpdated?: () => void;
	onDoubleClickLeftList?: () => void;
	onKeyboardDownList?: (event: KeyboardEvent) => void;
	content?: ReactNode;
	options?: ReactNode;
	active?: boolean;
	disableParametersProperties?: boolean;
	basePath?: string;
	importTypes?: string;
	importAccept?: string;
	canImportFolder?: boolean;
	prepareImportFiles?: (files: ImportFile[]) => Promise<ImportFile[]>;
};

function PanelAssetsPreviewer({
	constructorType = Model.Base,
	assetID,
	dynamicValueID,
	list,
	itemsAvailable,
	setItemsAvailable,
	selectedItem,
	isSelectedLeftList,
	setIsSelectedLeftList,
	isInitiating,
	setIsInitiating,
	onChangeSelectedItem,
	getFolder,
	callBackCreateAsset,
	onAssetAdded,
	onListUpdated,
	onDoubleClickLeftList,
	content,
	options,
	active = false,
	disableParametersProperties = false,
	basePath,
	importTypes,
	importAccept,
	canImportFolder = false,
	prepareImportFiles,
}: Props) {
	const { t } = useTranslation();

	const [showAvailableContent, setShowAvailableContent] = useState(Project.current!.settings.showAvailableContent);
	const [forcedCurrentSelectedItemIDLeft, setForcedCurrentSelectedItemIDLeft] = useState<number | null>(null);
	const [forcedCurrentSelectedItemIDRight, setForcedCurrentSelectedItemIDRight] = useState<number | null>(null);
	const [isCheckedActivated, setIsCheckedActivated] = useState(dynamicValueID?.isActivated);
	const [isDraggingOver, setIsDraggingOver] = useState(false);

	const importFileInputRef = useRef<HTMLInputElement>(null);
	const importFolderInputRef = useRef<HTMLInputElement | null>(null);
	const dragCounterRef = useRef(0);
	const hasInitiatedRef = useRef(false);
	if (isInitiating) {
		hasInitiatedRef.current = true;
	}

	const dispatch = useDispatch();

	const handleChangePicturesShowAvailableContent = async (b: boolean) => {
		setShowAvailableContent(b);
		Project.current!.settings.showAvailableContent = b;
		await Project.current!.settings.save();
	};

	const handleClickOpenDefaultFolder = async () => {
		await IO.openFolder(Paths.join(Project.current!.systems.PATH_BR, basePath));
	};

	const handleClickOpenProjectFolder = async () => {
		await IO.openFolder(Paths.join(Project.current!.getPath(), basePath));
	};

	const handleClickImportDLCs = async () => {
		dispatch(triggerDLCs(true));
	};

	const handleChangeSelectedItemLeft = (node: Node | null) => {
		if (node || !itemsAvailable) {
			onChangeSelectedItem(node);
			setIsSelectedLeftList?.(true);
			setForcedCurrentSelectedItemIDRight(-1);
		}
	};

	const handleChangeSelectedItemRight = (node: Node | null) => {
		if (node && !isInitiating) {
			onChangeSelectedItem(node);
			setIsSelectedLeftList?.(false);
			setForcedCurrentSelectedItemIDLeft(-2);
		}
		if (isInitiating) {
			setForcedCurrentSelectedItemIDLeft(assetID !== undefined ? assetID : -1);
			setIsInitiating(false);
		}
	};

	const handleClickMoveLeft = async () => {
		if (selectedItem) {
			const newItem = selectedItem.clone();
			newItem.id = Model.Base.generateNewIDfromList(list.map((node) => node.content));
			if (onAssetAdded) {
				await onAssetAdded(newItem);
			}
			const node = Node.create(newItem);
			list.push(node);
			setForcedCurrentSelectedItemIDLeft(newItem.id);
			handleChangeSelectedItemLeft(node);
			onListUpdated?.();
		}
	};

	const getTextRight = (node: Node): ReactNode => {
		const { dlc, name } = node.content as Model.Asset;
		if (!dlc) {
			return undefined;
		}
		return (
			<Flex
				one
				className='textEllipsis'
				style={{ display: 'block' }}
				title={`${Model.Base.STRING_START}[${dlc}] ${name}`}
			>
				{Model.Base.STRING_START}
				<span style={{ color: 'var(--green-color)' }}>[{dlc}]</span> {name}
			</Flex>
		);
	};

	const canDeleteRight = (node: Node | null) => !!node && !(node.content as Model.Asset).isBR;

	const handleDeleteRight = async (node: Node) => {
		await removeFile(node.content.getPath());
	};

	const handleChangeActivated = (b: boolean) => {
		setIsCheckedActivated(b);
		dynamicValueID!.isActivated = b;
	};

	const handleClickExport = async () => {
		if (Constants.IS_DESKTOP) {
			if (!(await checkFileExists(selectedItem!.getPath()))) {
				dispatch(showWarning(t('warning.asset.not.found')));
				return;
			}
			const path = await IO.openFolderDialog();
			if (!path) {
				return;
			}
			try {
				await IO.copyFile(selectedItem!.getPath(), Paths.join(path, selectedItem!.name));
			} catch {
				dispatch(showWarning(t('warning.asset.not.found')));
			}
		} else {
			await LocalFile.download(selectedItem!.getPath(), (selectedItem as Model.Picture).isBR);
		}
	};

	const handleRefresh = useCallback(async () => {
		if (!getFolder || !callBackCreateAsset || !setItemsAvailable) {
			return;
		}
		Model.Picture.invalidateCache();
		const files = await getAllFilesFromFolder(getFolder(true, ''));
		const customNames = await getFiles(getFolder(false, ''));
		const dlcNames: [string, string][] = [];
		const dlcs = Constants.IS_DESKTOP ? await IO.getFolders(Project.current!.systems.PATH_DLCS) : [];
		dlcs.sort((a, b) => a.localeCompare(b));
		for (const dlc of dlcs) {
			const path = getFolder(false, dlc);
			if (await checkFileExists(path)) {
				const names = await getFiles(path);
				for (const name of names) {
					dlcNames.push([name, dlc]);
				}
			}
		}
		setItemsAvailable([
			...Node.createList(
				files.map((name, index) => callBackCreateAsset(index + 1, name)),
				false,
			),
			...Node.createList(
				customNames.map((name, index) => callBackCreateAsset(files.length + index + 1, name, false)),
				false,
			),
			...Node.createList(
				dlcNames.map(([name, dlc], index) =>
					callBackCreateAsset(files.length + customNames.length + index + 1, name, false, dlc),
				),
				false,
			),
		]);
	}, [callBackCreateAsset, getFolder, setItemsAvailable]);

	const handleClickPlus = async () => {
		importFileInputRef.current?.click();
	};

	const handleClickImportFolder = async () => {
		importFolderInputRef.current?.click();
	};

	const fileMatchesImportTypes = (file: File): boolean => {
		if (!importTypes) {
			return true;
		}
		return importTypes.split(',').some((token) => {
			const t = token.trim();
			if (t.startsWith('.')) {
				return file.name.toLowerCase().endsWith(t.toLowerCase());
			}
			if (t.endsWith('/*')) {
				return file.type.startsWith(t.slice(0, -1));
			}
			return file.type === t;
		});
	};

	const getImportTypesLabel = (): string => {
		if (!importTypes) {
			return '';
		}
		const extensions = importTypes
			.split(',')
			.map((token) => {
				const t = token.trim();
				if (t.startsWith('.')) {
					return t.toLowerCase();
				}
				return '';
			})
			.filter((extension, index, list) => extension && list.indexOf(extension) === index);
		return extensions.length > 0 ? ` (${extensions.join(', ')})` : '';
	};

	const resolveImportNames = async (folder: string, files: File[]): Promise<{ file: File; name: string }[]> => {
		const existing = new Set((await getFiles(folder)).map((name) => name.toLowerCase()));
		const used = new Set<string>();
		const result: { file: File; name: string }[] = [];
		for (const file of files) {
			const [base, extension] = splitFileName(file.name);
			for (let n = 1; ; n++) {
				const candidate = n === 1 ? file.name : `${base} (${n})${extension}`;
				const key = candidate.toLowerCase();
				if (used.has(key)) {
					continue;
				}
				if (existing.has(key)) {
					if (await isSameContent(Paths.join(folder, candidate), file)) {
						break;
					}
					continue;
				}
				used.add(key);
				result.push({ file, name: candidate });
				break;
			}
		}
		return result;
	};

	const processImportFiles = async (importFiles: ImportFile[]) => {
		try {
			const prepared = prepareImportFiles ? await prepareImportFiles(importFiles) : importFiles;
			const matchingFiles = prepared.map(({ file }) => file).filter(fileMatchesImportTypes);
			const validFiles: File[] = [];
			for (const file of matchingFiles) {
				if (file.type.startsWith('image/')) {
					const maxSize = Manager.GL.mainContext?.renderer?.capabilities?.maxTextureSize ?? 4096;
					try {
						const bitmap = await createImageBitmap(file);
						const { width, height } = bitmap;
						bitmap.close();
						if (width > maxSize || height > maxSize) {
							dispatch(
								showWarning(
									`"${file.name}" (${width}×${height}) exceeds the GPU maximum texture size of ${maxSize}px and cannot be imported.`,
								),
							);
							continue;
						}
					} catch {
						// Can't check dimensions, allow through
					}
				}
				validFiles.push(file);
			}
			const folder = Paths.join(Project.current!.getPath(), basePath);
			const namedFiles = await resolveImportNames(folder, validFiles);
			if (Constants.IS_DESKTOP) {
				for (const { file, name } of namedFiles) {
					const arrayBuffer = await file.arrayBuffer();
					const buffer = new Uint8Array(arrayBuffer);
					await IO.createFile(Paths.join(folder, name), buffer);
				}
			} else {
				const filePromises = namedFiles.map(({ file, name }) => {
					return new Promise<{ base64: string; name: string }>((resolve, reject) => {
						const reader = new FileReader();
						reader.readAsDataURL(file);
						reader.onload = () => resolve({ base64: reader.result as string, name });
						reader.onerror = (error) => reject(error);
					});
				});
				const base64Files = await Promise.all(filePromises);
				for (const { name, base64 } of base64Files) {
					await LocalFile.createFile(Paths.join(Project.current!.getPath(), basePath, name), base64);
				}
			}
			await handleRefresh();
		} catch (error) {
			dispatch(showWarning(error instanceof Error ? error.message : String(error)));
		}
	};

	const handleImportInputChange = async (input: HTMLInputElement | null) => {
		if (!input) {
			return;
		}
		const files = Array.from(input.files || []).map((file) => ({
			file,
			path: file.webkitRelativePath || file.name,
		}));
		input.value = '';
		await processImportFiles(files);
	};

	const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
		e.preventDefault();
		dragCounterRef.current++;
		if (e.dataTransfer.types.includes('Files')) {
			setIsDraggingOver(true);
		}
	};

	const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
		e.preventDefault();
		dragCounterRef.current--;
		if (dragCounterRef.current === 0) {
			setIsDraggingOver(false);
		}
	};

	const dragItemsMatchImportTypes = (e: DragEvent<HTMLDivElement>): boolean => {
		if (!importTypes) {
			return true;
		}
		const items = Array.from(e.dataTransfer.items).filter((item) => item.kind === 'file');
		if (items.length === 0) {
			return false;
		}
		const tokens = importTypes.split(',').map((t) => t.trim());
		return items.some((item) =>
			tokens.some((token) => {
				if (token.startsWith('.')) {
					return true; // filename not accessible during drag, allow optimistically
				}
				if (token.endsWith('/*')) {
					return item.type.startsWith(token.slice(0, -1));
				}
				return item.type === token;
			}),
		);
	};

	const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
		e.preventDefault();
		e.dataTransfer.dropEffect = dragItemsMatchImportTypes(e) ? 'copy' : 'none';
	};

	const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
		e.preventDefault();
		dragCounterRef.current = 0;
		setIsDraggingOver(false);
		const entries = Array.from(e.dataTransfer.items)
			.filter((item) => item.kind === 'file')
			.map((item) => item.webkitGetAsEntry());
		const fallbackFiles = Array.from(e.dataTransfer.files);
		let files: ImportFile[] = [];
		if (entries.length > 0 && entries.every((entry) => !!entry)) {
			for (const entry of entries) {
				files.push(...(await readEntryFiles(entry!)));
			}
		} else {
			files = fallbackFiles.map((file) => ({ file, path: file.name }));
		}
		if (files.length > 0) {
			await processImportFiles(files);
		}
	};

	useEffect(() => {
		if (isInitiating) {
			handleRefresh().catch(console.error);
		}
	}, [handleRefresh, isInitiating]);

	useEffect(() => {
		if (!itemsAvailable) {
			return;
		}
		const handleUpdate = () => {
			void handleRefresh().catch(console.error);
		};
		window.addEventListener('focus', handleUpdate);
		window.addEventListener('dlcs-updated', handleUpdate);
		return () => {
			window.removeEventListener('focus', handleUpdate);
			window.removeEventListener('dlcs-updated', handleUpdate);
		};
	}, [handleRefresh, itemsAvailable]);

	const importTypesLabel = getImportTypesLabel();

	return (
		<Flex column spacedLarge fillWidth fillHeight>
			{itemsAvailable && (
				<Flex spacedLarge>
					<Flex one>
						<Checkbox isChecked={showAvailableContent} onChange={handleChangePicturesShowAvailableContent}>
							{t('show.available.content')}
						</Checkbox>
					</Flex>
					{Constants.IS_DESKTOP && (
						<Flex spaced>
							<Button onClick={handleClickOpenDefaultFolder}>{t('open.default.folder')}...</Button>
							<Button onClick={handleClickOpenProjectFolder}>{t('open.project.folder')}...</Button>
							<Button onClick={handleClickImportDLCs}>{t('import.dlc.s')}...</Button>
						</Flex>
					)}
				</Flex>
			)}
			<Flex columnMobile one spacedLarge fillHeight>
				<Flex column>
					<Flex one zeroHeight>
						{(list.length > 0 || (itemsAvailable && hasInitiatedRef.current)) && (
							<Tree
								constructorType={constructorType}
								list={list}
								minWidth={TREES_LARGE_MIN_WIDTH}
								inputNameWidth={INPUT_TYPE_WIDTH.FILL}
								onSelectedItem={handleChangeSelectedItemLeft}
								onListUpdated={onListUpdated}
								defaultSelectedID={assetID}
								forcedCurrentSelectedItemID={forcedCurrentSelectedItemIDLeft}
								setForcedCurrentSelectedItemID={setForcedCurrentSelectedItemIDLeft}
								onDoubleClick={onDoubleClickLeftList}
								disabled={isCheckedActivated}
								showEditName
								canEditName={(node) => !(node.content as Model.Asset).isBR}
								cannotAdd={!!itemsAvailable}
								cannotEdit={!!itemsAvailable}
								cannotUpdateListSize
								doNotOpenDialog={!itemsAvailable}
							/>
						)}
					</Flex>
				</Flex>
				<Flex columnMobile one spacedLarge>
					{showAvailableContent && itemsAvailable && (
						<>
							<Flex column centerSelfV>
								<Button
									buttonType={BUTTON_TYPE.PRIMARY}
									icon={<FaAngleDoubleLeft />}
									disabled={isSelectedLeftList || !selectedItem}
									onClick={handleClickMoveLeft}
								/>
							</Flex>
							<Flex
								column
								spaced
								className='assetDropZone'
								onDragEnter={handleDragEnter}
								onDragLeave={handleDragLeave}
								onDragOver={handleDragOver}
								onDrop={handleDrop}
							>
								<Flex className='textSmallDetail' spaced>
									{t('drop.custom.assets.here')}
									{importTypesLabel && <div className='textSmallDetail'>{importTypesLabel}</div>}:
								</Flex>
								<Flex one zeroHeight className='assetDropTree'>
									{isDraggingOver && (
										<div
											className='assetDropOverlay'
											onDragOver={handleDragOver}
											onDrop={(e) => {
												e.stopPropagation();
												void handleDrop(e);
											}}
										/>
									)}
									<Tree
										list={itemsAvailable}
										onSelectedItem={handleChangeSelectedItemRight}
										onDoubleClick={handleClickMoveLeft}
										minWidth={TREES_LARGE_MIN_WIDTH}
										inputNameWidth={INPUT_TYPE_WIDTH.FILL}
										forcedCurrentSelectedItemID={forcedCurrentSelectedItemIDRight}
										setForcedCurrentSelectedItemID={setForcedCurrentSelectedItemIDRight}
										defaultSelectedID={-1}
										cannotAdd
										cannotEdit
										cannotDragDrop
										canDelete={canDeleteRight}
										onDeleteItem={handleDeleteRight}
										doNotShowID
										getText={getTextRight}
										noFirstSelection
										canBeEmpty
									/>
								</Flex>
								<Flex spaced>
									<Flex one>
										<Button fillWidth onClick={handleRefresh}>
											{t('refresh')}
										</Button>
									</Flex>
									<Flex one>
										<Button
											fillWidth
											onClick={handleClickExport}
											disabled={!selectedItem || selectedItem.id <= 0}
										>
											{t('export')}...
										</Button>
									</Flex>
									<Flex one>
										<Button fillWidth onClick={handleClickPlus}>
											{t('import')}...
										</Button>
									</Flex>
									{canImportFolder && (
										<Flex one>
											<Button fillWidth onClick={handleClickImportFolder}>
												{t('import.folder')}...
											</Button>
										</Flex>
									)}
									<input
										ref={importFileInputRef}
										type='file'
										multiple
										hidden
										onChange={() => handleImportInputChange(importFileInputRef.current)}
										accept={importAccept ?? importTypes}
									/>
									{canImportFolder && (
										<input
											ref={(element) => {
												importFolderInputRef.current = element;
												if (element) {
													element.webkitdirectory = true;
												}
											}}
											type='file'
											multiple
											hidden
											onChange={() => handleImportInputChange(importFolderInputRef.current)}
										/>
									)}
								</Flex>
							</Flex>
						</>
					)}
					<Flex one column zeroWidthNoMobile spacedLarge style={{ minHeight: '500px' }}>
						{selectedItem && (
							<>
								<Flex one className='scrollable'>
									{content}
								</Flex>
								<div>{options}</div>
							</>
						)}
					</Flex>
				</Flex>
			</Flex>
			{active && dynamicValueID && (
				<Flex spaced>
					<Checkbox isChecked={isCheckedActivated} onChange={handleChangeActivated}>
						{t('select.by.id')}:
					</Checkbox>
					<DynamicValueSelector
						value={dynamicValueID}
						optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.NUMBER}
						disabled={!isCheckedActivated}
						disableParametersProperties={disableParametersProperties}
					/>
				</Flex>
			)}
		</Flex>
	);
}

export default PanelAssetsPreviewer;
