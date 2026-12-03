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
import { Paths } from '../../common';
import { openWebsite, readPublicFile } from '../../common/Platform';
import { Project } from '../../core/Project';
import Flex from '../Flex';
import Dialog from './Dialog';
import FooterOK from './footers/FooterOK';

type PatreonJSONType = {
	current: string;
};

// Website subscribers and Patreon members, merged by the website; the bundled patreon.json when offline.
const SUPPORTERS_URL = 'https://rpg-paper-maker.com/api/supporters';
const SUPPORTERS_TIMEOUT = 4000;

async function fetchSupporters(): Promise<PatreonJSONType | null> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), SUPPORTERS_TIMEOUT);
	try {
		const response = await fetch(SUPPORTERS_URL, { cache: 'no-store', signal: controller.signal });
		const data = response.ok ? await response.json() : null;
		return typeof data?.current === 'string' && data.current.trim() ? { current: data.current.trim() } : null;
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}

type Props = {
	setIsOpen: (b: boolean) => void;
};

function DialogAbout({ setIsOpen }: Props) {
	const { t } = useTranslation();

	const [isLoading, setIsLoading] = useState(true);
	const [patreons, setPatreons] = useState<PatreonJSONType>();

	const changelogsLink = 'https://github.com/RPG-Paper-Maker/RPG-Paper-Maker/tree/master/changelogs';

	const initialize = async () => {
		setPatreons((await fetchSupporters()) ?? JSON.parse(await readPublicFile(Paths.FILE_PATREON)));
		setIsLoading(false);
	};

	const handleClose = async () => {
		setIsOpen(false);
	};

	useLayoutEffect(() => {
		initialize().catch(console.error);
	}, []);

	return (
		<Dialog
			isOpen
			title={`${t('about')}...`}
			footer={<FooterOK onOK={handleClose} />}
			onClose={handleClose}
			isLoading={isLoading}
			initialWidth='600px'
		>
			<Flex column spacedLarge fillWidth fillHeight>
				<div>
					RPG Paper Maker {Project.VERSION}, changelogs:{' '}
					<a
						href=''
						onClick={async (e) => {
							e.preventDefault();
							await openWebsite(changelogsLink);
						}}
					>
						{changelogsLink}
					</a>
				</div>
				http://rpg-paper-maker.com/
				<div>{t('thanks.patreon')}:</div>
				{patreons?.current}
				<div>RPG Paper Maker Copyright © {new Date().getFullYear()} Wano</div>
				<div>{t('copyright')}</div>
			</Flex>
		</Dialog>
	);
}

export default DialogAbout;
