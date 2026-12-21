/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { JSONType } from '../../common';
import { writeJSON } from '../../common/Platform';
import { getPluginLayoutColumns, getPluginLayoutWidthForColumns, resolvePluginLayout } from '../../core/PluginLayout';
import { Model } from '../../Editor';
import Flex from '../Flex';
import PluginParametersLayout from '../panels/plugins/PluginParametersLayout';
import Dialog from './Dialog';
import FooterCancelOK from './footers/FooterCancelOK';

type Props = {
	plugin: Model.Plugin;
	setIsOpen: (b: boolean) => void;
};

function DialogPluginParameters({ plugin, setIsOpen }: Props) {
	const { t } = useTranslation();

	const [isLoading, setIsLoading] = useState(false);
	const [parameters] = useState(() =>
		plugin.parameters.map((parameter, index) => {
			const copy = parameter.clone();
			copy.defaultParameter = parameter.defaultParameter ?? plugin.defaultParameters[index];
			return copy;
		}),
	);

	const initialWidth = useMemo(() => {
		const columns = getPluginLayoutColumns(resolvePluginLayout(plugin.layout, parameters));
		if (columns <= 1) {
			return undefined;
		}
		const width = getPluginLayoutWidthForColumns(columns) + 60;
		return window.innerWidth <= width ? '100%' : `${width}px`;
	}, []);

	const handleAccept = async () => {
		setIsLoading(true);
		plugin.parameters = parameters;
		const json = {} as JSONType;
		plugin.writeDetails(json);
		await writeJSON(plugin.getPath(), json);
		setIsLoading(false);
		setIsOpen(false);
	};

	const handleReject = () => {
		setIsOpen(false);
	};

	return (
		<Dialog
			title={plugin.name}
			isOpen
			footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
			onClose={handleReject}
			initialWidth={initialWidth}
			isLoading={isLoading}
			initialHeight='calc(100% - 50px)'
		>
			{parameters.length > 0 ? (
				<PluginParametersLayout
					parameters={parameters}
					defaultParameters={plugin.defaultParameters}
					layout={plugin.layout}
				/>
			) : (
				<Flex className='textSmallDetail'>{t('plugin.no.parameters')}</Flex>
			)}
		</Dialog>
	);
}

export default DialogPluginParameters;
