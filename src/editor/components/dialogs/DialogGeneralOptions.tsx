/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { Constants } from '../../common';
import { EngineSettings } from '../../data';
import { Model } from '../../Editor';
import {
	RootState,
	setEngineFontSize,
	setInsertAboveSelection,
	setLivePreview,
	setShowCommandLineNumbers,
	setTheme,
} from '../../store';
import Checkbox from '../Checkbox';
import Dropdown from '../Dropdown';
import Flex from '../Flex';
import Form, { Label, Value } from '../Form';
import InputNumber from '../InputNumber';
import Dialog from './Dialog';
import FooterCancelOK from './footers/FooterCancelOK';

type Props = {
	setIsOpen: (b: boolean) => void;
};

function DialogGeneralOptions({ setIsOpen }: Props) {
	const { t } = useTranslation();

	const [isLoading, setIsLoading] = useState(false);
	const [updaterType, setUpdaterType] = useState(EngineSettings.current!.updaterType);
	const [getUnstableVersions, setGetUnstableVersions] = useState(EngineSettings.current!.getUnstableVersions);

	const theme = useSelector((state: RootState) => state.settings.theme);
	const engineFontSize = useSelector((state: RootState) => state.settings.engineFontSize);
	const livePreview = useSelector((state: RootState) => state.settings.livePreview);
	const showCommandLineNumbers = useSelector((state: RootState) => state.settings.showCommandLineNumbers);
	const insertAboveSelection = useSelector((state: RootState) => state.settings.insertAboveSelection);

	const dispatch = useDispatch();

	const themeID = Constants.THEMES.indexOf(theme);

	const handleChangeTheme = (t: number) => {
		dispatch(setTheme(Constants.THEMES[t]));
	};

	const handleChangeEngineFontSize = (v: number) => {
		dispatch(setEngineFontSize(v));
	};

	const handleChangeLivePreview = (v: boolean) => {
		dispatch(setLivePreview(v));
	};

	const handleChangeShowCommandLineNumbers = (v: boolean) => {
		dispatch(setShowCommandLineNumbers(v));
	};

	const handleChangeInsertAboveSelection = (v: boolean) => {
		dispatch(setInsertAboveSelection(v));
	};

	const handleAccept = async () => {
		setIsLoading(true);
		EngineSettings.current!.theme = themeID;
		EngineSettings.current!.engineFontSize = engineFontSize;
		EngineSettings.current!.livePreview = livePreview;
		EngineSettings.current!.showCommandLineNumbers = showCommandLineNumbers;
		EngineSettings.current!.insertAboveSelection = insertAboveSelection;
		EngineSettings.current!.updaterType = updaterType;
		EngineSettings.current!.getUnstableVersions = getUnstableVersions;
		await EngineSettings.current!.save();
		setIsOpen(false);
	};

	const handleReject = async () => {
		handleChangeTheme(EngineSettings.current!.theme);
		dispatch(setEngineFontSize(EngineSettings.current!.engineFontSize));
		handleChangeLivePreview(EngineSettings.current!.livePreview);
		handleChangeShowCommandLineNumbers(EngineSettings.current!.showCommandLineNumbers);
		handleChangeInsertAboveSelection(EngineSettings.current!.insertAboveSelection);
		setIsOpen(false);
	};

	return (
		<>
			<Dialog
				isOpen
				title={`${t('general.options')}...`}
				footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
				onClose={handleReject}
				isLoading={isLoading}
			>
				<Flex column spacedLarge fillWidth fillHeight>
					<Form>
						<Label>{t('theme')}</Label>
						<Value>
							<Dropdown
								selectedID={themeID}
								onChange={handleChangeTheme}
								options={Model.Base.mapListIndex(['Dark', 'White'])}
								translateOptions
							/>
						</Value>
						<Label>{t('engine.font.size')}</Label>
						<Value>
							<InputNumber
								value={engineFontSize}
								onChange={handleChangeEngineFontSize}
								min={8}
								max={24}
								suffixPlaceholder='px'
							/>
						</Value>
						<Label>{t('live.preview')}</Label>
						<Value>
							<Checkbox isChecked={livePreview} onChange={handleChangeLivePreview} />
						</Value>
						<Label>{t('show.command.line.numbers')}</Label>
						<Value>
							<Checkbox isChecked={showCommandLineNumbers} onChange={handleChangeShowCommandLineNumbers} />
						</Value>
						<Label>{t('insert.above.selection')}</Label>
						<Value>
							<Checkbox isChecked={insertAboveSelection} onChange={handleChangeInsertAboveSelection} />
						</Value>
						{Constants.IS_DESKTOP && (
							<>
								<Label>{t('auto.updater')}</Label>
								<Value>
									<Dropdown
										selectedID={updaterType}
										onChange={setUpdaterType}
										options={Model.Base.UPDATER_OPTIONS}
										translateOptions
									/>
								</Value>
								<Label>{t('get.unstable.versions')}</Label>
								<Value>
									<Checkbox isChecked={getUnstableVersions} onChange={setGetUnstableVersions} />
								</Value>
							</>
						)}
					</Form>
				</Flex>
			</Dialog>
		</>
	);
}

export default DialogGeneralOptions;
