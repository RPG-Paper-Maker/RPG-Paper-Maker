/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MdCheck } from 'react-icons/md';
import { useDispatch } from 'react-redux';
import { Constants, IO, Paths } from '../../common';
import { Project } from '../../core/Project';
import { setNeedsReloadMap, showWarning } from '../../store';
import Button from '../Button';
import Flex from '../Flex';
import TooltipInformation from '../TooltipInformation';
import Dialog, { Z_INDEX_LEVEL } from './Dialog';
import FooterOK from './footers/FooterOK';

type Props = {
	setIsOpen: (b: boolean) => void;
};

function DialogDLCs({ setIsOpen }: Props) {
	const { t } = useTranslation();

	const [isLoading, setIsLoading] = useState(true);
	const [dlcs, setDlcs] = useState<string[]>([]);

	const dispatch = useDispatch();
	const dlcsPath = Project.current!.systems.PATH_DLCS;

	const updateDLCsList = async () => {
		setDlcs(await IO.getFolders(dlcsPath));
	};

	const handleClickImportDLC = async () => {
		const path = await IO.openFolderDialog();
		if (!path) {
			return;
		}
		setIsLoading(true);
		try {
			const destination = Paths.join(dlcsPath, Paths.getFileName(path));
			if (Paths.normalize(path) !== destination) {
				await IO.copyFolder(path, destination);
			}
			await updateDLCsList();
			window.dispatchEvent(new Event('dlcs-updated'));
			dispatch(setNeedsReloadMap());
		} catch (error) {
			dispatch(showWarning(error instanceof Error ? error.message : String(error)));
		} finally {
			setIsLoading(false);
		}
	};

	const handleClose = () => {
		setIsOpen(false);
	};

	useLayoutEffect(() => {
		updateDLCsList()
			.catch(console.error)
			.finally(() => setIsLoading(false));
	}, []);

	return (
		<Dialog
			isOpen
			title={t('dlcs')}
			footer={<FooterOK onOK={handleClose} />}
			onClose={handleClose}
			isLoading={isLoading}
			initialWidth='300px'
			initialHeight='300px'
			zIndex={Z_INDEX_LEVEL.LAYER_TWO}
		>
			<Flex column spacedLarge fillWidth fillHeight>
				<Flex centerV spaced>
					<Flex one />
					<Button onClick={handleClickImportDLC}>{t('import.dlc.s')}...</Button>
					<TooltipInformation text={t('import.dlc.s.description')} />
					<Flex one />
				</Flex>
				<Flex column spaced>
					{dlcs.map((name) => (
						<Flex key={name} centerV spaced>
							<MdCheck color={Constants.COLOR_GREEN} />
							{name}
						</Flex>
					))}
				</Flex>
			</Flex>
		</Dialog>
	);
}

export default DialogDLCs;
