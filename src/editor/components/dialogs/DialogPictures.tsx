/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { ReactNode, useLayoutEffect, useMemo, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { ArrayUtils, Constants, PICTURE_KIND } from '../../common';
import { DynamicValue } from '../../core/DynamicValue';
import { Node } from '../../core/Node';
import { Project } from '../../core/Project';
import { Rectangle } from '../../core/Rectangle';
import { Model, Scene } from '../../Editor';
import { showWarning } from '../../store';
import Checkbox from '../Checkbox';
import Flex from '../Flex';
import Groupbox from '../Groupbox';
import InputNumber from '../InputNumber';
import PanelAssetsPreviewer from '../panels/PanelAssetsPreviewer';
import Tab from '../Tab';
import TextureCharacterSelector from '../TextureCharacterSelector';
import TextureLimitSelector from '../TextureLimitSelector';
import TexturePreviewer from '../TexturePreviewer';
import TextureSquareSelector from '../TextureSquareSelector';
import Tree, { TREES_MIN_WIDTH } from '../Tree';
import Dialog, { Z_INDEX_LEVEL } from './Dialog';
import FooterCancelOK from './footers/FooterCancelOK';

type Props = {
	kind?: PICTURE_KIND;
	defaultKind?: PICTURE_KIND;
	setIsOpen: (b: boolean) => void;
	pictureID?: number;
	dynamicPictureID?: DynamicValue;
	indexX?: number;
	indexY?: number;
	selectionRectangle?: Rectangle;
	rectTileset?: Rectangle;
	onAccept?: (
		picture: Model.Picture,
		rect: Rectangle,
		isTileset: boolean,
		isDynamicID: boolean,
		selectionRectangle: Rectangle,
	) => void;
	onAcceptSelection?: (picture: Model.Picture, rect: Rectangle) => void;
	onReject?: () => void;
	active?: boolean;
};

function DialogPictures({
	kind,
	defaultKind,
	setIsOpen,
	pictureID,
	dynamicPictureID,
	indexX,
	indexY,
	selectionRectangle,
	rectTileset,
	onAccept,
	onAcceptSelection,
	onReject,
	active = false,
}: Props) {
	const { t } = useTranslation();

	const [isLoading, setIsLoading] = useState(false);
	const [isInitiating, setIsInitiating] = useState(false);
	const [pictures, setPictures] = useState<Node[]>([]);
	const [picturesAvailable, setPicturesAvailable] = useState<Node[]>([]);
	const [selectedPicture, setSelectedPicture] = useState<Model.Picture | null>(null);
	const [selectedRectTileset, setSelectedRectTileset] = useState(
		() => rectTileset?.clone() ?? selectionRectangle?.clone() ?? new Rectangle(),
	);
	const [selectedRect, setSelectedRect] = useState(() => selectionRectangle?.clone() ?? new Rectangle());
	const [isStopAnimation, setIsStopAnimation] = useState(false);
	const [isClimbAnimation, setIsClimbAnimation] = useState(false);
	const [frames, setFrames] = useState(0);
	const [isSelectedLeftList, setIsSelectedLeftList] = useState(true);
	const [newDynamicPictureID, setNewDynamicPictureID] = useState(dynamicPictureID);
	const [selectedKind, setSelectedKind] = useState(kind ?? defaultKind);
	const isSelectionMode = kind !== undefined || onAccept !== undefined || onAcceptSelection !== undefined;
	const [, forceUpdateLimit] = useReducer((x: number) => x + 1, 0);
	const [activeTabIndex, setActiveTabIndex] = useState(0);

	const dispatch = useDispatch();

	const limitTabTitles = useMemo(() => {
		const selection = Model.TreeMapTag.create(0, t('selection'));
		const limit = Model.TreeMapTag.create(1, t('limit'));
		if (selectedKind === PICTURE_KIND.BATTLERS) {
			limit.tooltip = t('tooltip.battlers.limit');
		} else if (selectedKind === PICTURE_KIND.CHARACTERS) {
			limit.tooltip = t('tooltip.characters.limit');
		}
		return [selection, limit];
	}, [t, selectedKind]);

	const folders = useMemo(
		() =>
			kind === undefined
				? [
						Node.create(Model.TreeMapTag.create(-1, 'Images'), [
							Node.create(
								Model.TreeMapTag.create(-2, 'HUD'),
								Node.createList(
									[
										Model.TreeMapTag.create(PICTURE_KIND.ANIMATIONS, 'Animations'),
										Model.TreeMapTag.create(PICTURE_KIND.BARS, 'Bars'),
										Model.TreeMapTag.create(PICTURE_KIND.FACESETS, 'Facesets'),
										Model.TreeMapTag.create(PICTURE_KIND.ICONS, 'Icons'),
										Model.TreeMapTag.create(PICTURE_KIND.PICTURES, 'Pictures'),
										Model.TreeMapTag.create(PICTURE_KIND.TITLE_SCREENS, 'TitleScreens'),
										Model.TreeMapTag.create(PICTURE_KIND.WINDOW_SKINS, 'WindowSkins'),
										Model.TreeMapTag.create(PICTURE_KIND.GAME_OVERS, 'GameOver'),
									],
									false,
								),
							),
							Node.create(
								Model.TreeMapTag.create(-3, 'Textures2D'),
								Node.createList(
									[
										Model.TreeMapTag.create(PICTURE_KIND.AUTOTILES, 'Autotiles'),
										Model.TreeMapTag.create(PICTURE_KIND.BATTLERS, 'Battlers'),
										Model.TreeMapTag.create(PICTURE_KIND.CHARACTERS, 'Characters'),
										Model.TreeMapTag.create(PICTURE_KIND.MOUNTAINS, 'Mountains'),
										Model.TreeMapTag.create(PICTURE_KIND.OBJECTS_3D, 'Objects3D'),
										Model.TreeMapTag.create(PICTURE_KIND.TILESETS, 'Tilesets'),
										Model.TreeMapTag.create(PICTURE_KIND.WALLS, 'Walls'),
										Model.TreeMapTag.create(PICTURE_KIND.SKYBOXES, 'SkyBoxes'),
										Model.TreeMapTag.create(PICTURE_KIND.PARTICLES, 'Particles'),
									],
									false,
								),
							),
						]),
					]
				: [],
		[kind],
	);

	const initialize = async () => {
		setIsInitiating(true);
		setNewDynamicPictureID(dynamicPictureID?.clone());
		setIsSelectedLeftList(true);
		const list = Project.current!.pictures.getList(selectedKind!);
		setPictures(
			Node.createList(
				isSelectionMode ? list : list.filter((picture) => !picture.isTilesetPlaceholder()),
				isSelectionMode,
			),
		);
		let rect = new Rectangle();
		let rectT = new Rectangle();
		if (pictureID !== undefined) {
			const picture = Project.current!.pictures.getByID(selectedKind!, pictureID);
			updateSelectedPicture(picture);
			if (selectedKind === PICTURE_KIND.TILESETS && rectTileset) {
				rectT = rectTileset.clone();
			} else if (pictureID === 0) {
				if (rectTileset) {
					rectT = rectTileset.clone();
				} else if (selectionRectangle) {
					rectT = selectionRectangle.clone();
				}
			} else if (selectionRectangle) {
				rect = selectionRectangle.clone();
			} else {
				if (indexX !== undefined && indexY !== undefined) {
					rect = new Rectangle(indexX, indexY, 1, 1);
				}
			}
		}
		setSelectedRect(rect);
		setSelectedRectTileset(rectT);
	};

	const reset = () => {
		setSelectedPicture(null);
		setPictures([]);
		setPicturesAvailable([]);
	};

	const updateSelectedPicture = (picture?: Model.Picture | null) => {
		setSelectedPicture(picture ?? null);
		if (picture) {
			setIsStopAnimation(picture.isStopAnimation);
			setIsClimbAnimation(picture.isClimbAnimation);
			setFrames(picture.frames ?? 0);
		} else {
			setIsStopAnimation(false);
			setIsClimbAnimation(false);
			setFrames(0);
		}
	};

	const getFolder = (isBR = true, dlc = '') => Model.Picture.getFolder(selectedKind!, isBR, dlc);

	const callBackCreateAsset = (id: number, name: string, isBR = true, dlc = '') =>
		Model.Picture.createPicture(selectedKind!, id, name, isBR, dlc);

	const handleAssetAdded = async (asset: Model.Base) => {
		if (selectedKind !== PICTURE_KIND.CHARACTERS && selectedKind !== PICTURE_KIND.BATTLERS) {
			return;
		}
		const picture = asset as Model.Picture;
		const systems = Project.current!.systems;
		const isCharacter = selectedKind === PICTURE_KIND.CHARACTERS;
		const frameColumns = picture.getFrames();
		const frameRows = isCharacter
			? 4 + (picture.isStopAnimation ? 4 : 0) + (picture.isClimbAnimation ? 4 : 0)
			: systems.battlersRows;
		await picture.applyAutoDetectLimit(frameColumns, frameRows);
	};

	const handleChangeSelectedPicture = (node: Node | null) => {
		const picture = node?.content instanceof Model.Picture ? node.content : null;
		if (selectedKind === PICTURE_KIND.CHARACTERS && picture?.id !== selectedPicture?.id) {
			setSelectedRect(
				picture?.id === pictureID && selectionRectangle ? selectionRectangle.clone() : new Rectangle(),
			);
		}
		updateSelectedPicture(picture);
	};

	const handleChangeStopAnimation = (b: boolean) => {
		setIsStopAnimation(b);
		if (selectedPicture) {
			selectedPicture.isStopAnimation = b;
		}
	};

	const handleChangeClimbAnimation = (b: boolean) => {
		setIsClimbAnimation(b);
		if (selectedPicture) {
			selectedPicture.isClimbAnimation = b;
		}
	};

	const handleChangeCustomFrames = (b: boolean) => {
		const value = b
			? selectedKind === PICTURE_KIND.BATTLERS
				? Project.current!.systems.battlersFrames
				: Project.current!.systems.FRAMES
			: 0;
		setFrames(value);
		if (selectedPicture) {
			selectedPicture.frames = value;
		}
	};

	const handleChangeFrames = (value: number) => {
		const v = Math.max(1, value);
		setFrames(v);
		if (selectedPicture) {
			selectedPicture.frames = v;
		}
	};

	const handleChangeFolder = (node: Node | null) => {
		setSelectedKind(node && node.content.id >= 0 ? node.content.id : undefined);
	};

	const handleListUpdated = () => {
		if (kind === undefined && selectedKind) {
			const list = Node.createListFromNodes<Model.Picture>(pictures);
			if (!isSelectionMode) {
				const placeholder = Project.current!.pictures
					.getList(selectedKind)
					.find((picture) => picture.isTilesetPlaceholder());
				if (placeholder) {
					ArrayUtils.insertAt(list, 1, placeholder);
				}
			}
			Project.current!.pictures.list.set(selectedKind, list);
		}
	};

	const handleAccept = async () => {
		if (!isSelectionMode) {
			setIsLoading(true);
			await Scene.Map.current?.reloadTextures();
			await Project.current!.pictures.save();
			setIsLoading(false);
			setIsOpen(false);
			reset();
		} else {
			if (selectedPicture === null || (!isSelectedLeftList && !newDynamicPictureID?.isActivated)) {
				dispatch(showWarning(t('warning.asset.selection')));
			} else {
				setIsLoading(true);
				await Scene.Map.current?.reloadTextures(selectedKind);
				Project.current!.pictures.list.set(selectedKind!, Node.createListFromNodes(pictures));
				await Project.current!.pictures.save();
				const isTileset = selectedPicture.id === 0;
				onAccept?.(
					selectedPicture,
					isTileset
						? selectedRectTileset.clone()
						: new Rectangle(selectedRect.x / selectedRect.width, selectedRect.y / selectedRect.height),
					isTileset,
					newDynamicPictureID?.isActivated ?? false,
					isTileset ? selectedRectTileset.clone() : selectedRect.clone(),
				);
				onAcceptSelection?.(
					selectedPicture,
					selectedKind === PICTURE_KIND.TILESETS ? selectedRectTileset.clone() : selectedRect.clone(),
				);
				if (active) {
					if (!newDynamicPictureID!.isActivated) {
						dynamicPictureID!.updateToDefaultNumber(selectedPicture.id);
						dynamicPictureID!.isActivated = false;
					} else {
						dynamicPictureID!.copy(newDynamicPictureID!);
					}
				}
				setIsLoading(false);
				setIsOpen(false);
				reset();
			}
		}
	};

	const handleReject = async () => {
		if (!isSelectionMode) {
			setIsLoading(true);
			await Project.current!.pictures.load();
			setIsLoading(false);
		}
		onReject?.();
		setSelectedPicture(null);
		setIsOpen(false);
		reset();
	};

	useLayoutEffect(() => {
		if (selectedKind !== undefined) {
			reset();
			initialize().catch(console.error);
		} else {
			reset();
		}
	}, [selectedKind]);

	const handleChangeLimit = (rectangle: Rectangle) => {
		if (selectedPicture) {
			selectedPicture.limit = rectangle;
			forceUpdateLimit();
		}
	};

	const getLimitSelector = () => {
		if (!selectedPicture) {
			return null;
		}
		const systems = Project.current!.systems;
		const isCharacter = selectedKind === PICTURE_KIND.CHARACTERS;
		const frameColumns = frames > 0 ? frames : isCharacter ? systems.FRAMES : systems.battlersFrames;
		const frameRows = isCharacter
			? 4 + (isStopAnimation ? 4 : 0) + (isClimbAnimation ? 4 : 0)
			: systems.battlersRows;
		return (
			<TextureLimitSelector
				texture={selectedPicture.getPathNoCache()}
				frameColumns={frameColumns}
				frameRows={frameRows}
				limit={selectedPicture.limit}
				onChangeLimit={handleChangeLimit}
				base64={!selectedPicture.isBR}
			/>
		);
	};

	const wrapWithLimitTabs = (selectionContent: ReactNode) => {
		if (!isSelectedLeftList || !selectedPicture || selectedPicture.id <= 0) {
			return selectionContent;
		}
		return (
			<Tab
				titles={limitTabTitles}
				contents={[selectionContent, getLimitSelector()]}
				onCurrentIndexChanged={(index) => setActiveTabIndex(index)}
				lazyLoadingContent
			/>
		);
	};

	const getPreviewerContent = () => {
		if (selectedPicture) {
			const path = selectedPicture.getPathNoCache();
			if (!isSelectionMode) {
				switch (selectedKind) {
					case PICTURE_KIND.CHARACTERS:
					case PICTURE_KIND.BATTLERS:
						return wrapWithLimitTabs(<TexturePreviewer texture={path} base64={!selectedPicture.isBR} />);
					case PICTURE_KIND.FACESETS:
					case PICTURE_KIND.TILESETS:
						return <TexturePreviewer texture={path} base64={!selectedPicture.isBR} />;
				}
			}
			switch (selectedKind) {
				case PICTURE_KIND.CHARACTERS:
					if (selectedPicture.id === -1) {
						return null;
					}
					if (selectedPicture.id === 0) {
						return (
							<TextureSquareSelector
								texture={Project.current!.pictures.getByID(
									PICTURE_KIND.TILESETS,
									Scene.Map.current!.model.getTileset().pictureID,
								).getPathNoCache()}
								defaultRectangle={selectedRectTileset}
								onUpdateRectangle={setSelectedRectTileset}
								base64={!selectedPicture.isBR}
								doNotUpdateTexture
							/>
						);
					}
					return wrapWithLimitTabs(
						<TextureCharacterSelector
							key={selectedPicture.getPath()}
							texture={path}
							isStopAnimation={isStopAnimation}
							isClimbAnimation={isClimbAnimation}
							frames={frames}
							defaultRectangle={selectedRect}
							onUpdateRectangle={setSelectedRect}
							adjustPositionSize={!selectionRectangle || selectedPicture.id !== pictureID}
							base64={!selectedPicture.isBR}
						/>,
					);
				case PICTURE_KIND.BATTLERS:
					return wrapWithLimitTabs(
						<TextureSquareSelector
							texture={path}
							canChangeSize={false}
							columns={frames > 0 ? frames : Project.current!.systems.battlersFrames}
							rows={Project.current!.systems.battlersRows}
							defaultRectangle={selectedRect}
							onUpdateRectangle={setSelectedRect}
							adjustPositionSize
							base64={!selectedPicture.isBR}
							doNotUpdateTexture
							selectionSquareSize={Constants.BASE_SQUARE_SIZE / 2}
						/>,
					);
				case PICTURE_KIND.TILESETS:
					if (!onAcceptSelection) {
						return <TexturePreviewer texture={path} base64={!selectedPicture.isBR} />;
					}
					return (
						<TextureSquareSelector
							texture={path}
							defaultRectangle={selectedRectTileset}
							onUpdateRectangle={setSelectedRectTileset}
							base64={!selectedPicture.isBR}
							doNotUpdateTexture
						/>
					);
				case PICTURE_KIND.ICONS: {
					const size = (Project.current!.systems.iconsSize * 2) / Constants.BASE_SQUARE_SIZE;
					return (
						<TextureSquareSelector
							texture={path}
							canChangeSize={false}
							squareWidth={size}
							squareHeight={size}
							defaultRectangle={selectedRect}
							onUpdateRectangle={setSelectedRect}
							base64={!selectedPicture.isBR}
							doNotUpdateTexture
						/>
					);
				}
				case PICTURE_KIND.FACESETS: {
					const squareW = Project.current!.systems.facesetsSizeWidth / Constants.BASE_SQUARE_SIZE;
					const squareH = Project.current!.systems.facesetsSizeHeight / Constants.BASE_SQUARE_SIZE;
					return (
						<TextureSquareSelector
							texture={path}
							canChangeSize={false}
							divideWidth={2}
							divideHeight={2}
							squareWidth={squareW}
							squareHeight={squareH}
							defaultRectangle={selectedRect}
							onUpdateRectangle={setSelectedRect}
							base64={!selectedPicture.isBR}
							doNotUpdateTexture
						/>
					);
				}
				default:
					return <TexturePreviewer texture={path} base64={!selectedPicture.isBR} />;
			}
		}
	};

	const getFramesOption = () => (
		<Flex spaced centerV>
			<Checkbox isChecked={frames > 0} onChange={handleChangeCustomFrames}>
				{t('custom.frames')}
			</Checkbox>
			<InputNumber
				value={
					frames > 0
						? frames
						: selectedKind === PICTURE_KIND.BATTLERS
							? Project.current!.systems.battlersFrames
							: Project.current!.systems.FRAMES
				}
				onChange={handleChangeFrames}
				min={1}
				disabled={frames <= 0}
			/>
		</Flex>
	);

	const getPreviewerOptionsContent = () => {
		if (selectedPicture && isSelectedLeftList && activeTabIndex === 0) {
			switch (selectedKind) {
				case PICTURE_KIND.CHARACTERS:
					return selectedPicture.id === 0 ? null : (
						<Groupbox title={t('options')}>
							<Flex spacedLarge>
								<Checkbox isChecked={isStopAnimation} onChange={handleChangeStopAnimation}>
									{t('stop.animation')}
								</Checkbox>
								<Checkbox isChecked={isClimbAnimation} onChange={handleChangeClimbAnimation}>
									{t('climb.animation')}
								</Checkbox>
								{getFramesOption()}
							</Flex>
						</Groupbox>
					);
				case PICTURE_KIND.BATTLERS:
					return selectedPicture.id <= 0 ? null : (
						<Groupbox title={t('options')}>
							<Flex spacedLarge>{getFramesOption()}</Flex>
						</Groupbox>
					);
				default:
					return null;
			}
		}
	};

	return (
		<Dialog
			title={`${t(isSelectionMode ? 'select.picture' : 'pictures.manager')}...`}
			isOpen
			footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
			initialWidth={window.innerWidth <= 1000 ? '100%' : '80%'}
			initialHeight='calc(100% - 50px)'
			onClose={handleReject}
			zIndex={Z_INDEX_LEVEL.LAYER_TWO}
			isLoading={isLoading}
		>
			<Flex columnMobile spacedLarge fillWidth>
				{kind === undefined && (
					<Flex>
						<Tree
							constructorType={Model.TreeMapTag}
							list={folders}
							defaultSelectedID={selectedKind}
							minWidth={TREES_MIN_WIDTH}
							onSelectedItem={handleChangeFolder}
							cannotAdd
							cannotEdit
							cannotDragDrop
							cannotDelete
						/>
					</Flex>
				)}
				{selectedKind ? (
					<PanelAssetsPreviewer
						assetID={pictureID}
						dynamicValueID={newDynamicPictureID}
						list={pictures}
						itemsAvailable={picturesAvailable}
						setItemsAvailable={setPicturesAvailable}
						selectedItem={selectedPicture}
						isSelectedLeftList={isSelectedLeftList}
						setIsSelectedLeftList={setIsSelectedLeftList}
						isInitiating={isInitiating}
						setIsInitiating={setIsInitiating}
						onChangeSelectedItem={handleChangeSelectedPicture}
						getFolder={getFolder}
						callBackCreateAsset={callBackCreateAsset}
						onAssetAdded={handleAssetAdded}
						onListUpdated={handleListUpdated}
						content={getPreviewerContent()}
						options={getPreviewerOptionsContent()}
						active={active}
						basePath={Model.Picture.getLocalFolder(selectedKind)}
						importTypes='.png, .jpg, .jpeg'
					/>
				) : (
					<Flex one />
				)}
			</Flex>
		</Dialog>
	);
}

export default DialogPictures;
