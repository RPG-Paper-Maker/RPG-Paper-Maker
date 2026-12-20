/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { Fragment, forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Utils } from '../../../common';
import { Model } from '../../../Editor';
import Flex from '../../Flex';
import Form, { Label, Value } from '../../Form';
import Groupbox from '../../Groupbox';
import TooltipInformation from '../../TooltipInformation';
import PluginParameterValue from './PluginParameterValue';
import '../../../styles/DialogPlugin.css';

type Props = {
	plugin: Model.Plugin | null;
	triggerUpdateParameters?: boolean;
	onParametersUpdated?: () => void;
	disabled?: boolean;
};

const PanelPluginDetails = forwardRef(
	({ plugin, triggerUpdateParameters, onParametersUpdated, disabled = false }: Props, ref) => {
		const { t } = useTranslation();

		const [version, setVersion] = useState(0);

		const divClass = useMemo(() => Utils.getClassName({ disabledLabel: disabled }), [disabled]);

		const initialize = () => {
			setVersion((v) => v + 1);
		};

		const accept = () => {};

		useImperativeHandle(ref, () => ({
			initialize,
			accept,
		}));

		useLayoutEffect(() => {
			initialize();
		}, [plugin, triggerUpdateParameters]);

		return (
			plugin && (
				<Flex one column scrollable>
					<Flex one column spacedLarge scrollable>
						{plugin.pictureBase64 && (
							<img src={plugin.pictureBase64} className='pluginPicture' alt='plugin' />
						)}
						<div className={divClass}>
							<b>{t('name')}: </b>
							{plugin.name}
						</div>
						{plugin.author && (
							<div className={divClass}>
								<b>{t('author')}: </b>
								{plugin.author}
							</div>
						)}
						{plugin.description && (
							<div className={divClass}>
								<b>{t('description')}: </b>
								{plugin.description}
							</div>
						)}
						{plugin.version && (
							<div className={divClass}>
								<b>{t('version')}: </b>
								{plugin.version}
							</div>
						)}
						{plugin.website && (
							<div className={divClass}>
								<b>{t('website')}: </b>
								{disabled ? (
									plugin.website
								) : (
									<a href={plugin.website} target='_blank' rel='noreferrer'>
										{plugin.website}
									</a>
								)}
							</div>
						)}
						{plugin.tutorial && (
							<div className={divClass}>
								<b>{t('tutorial')}: </b>
								{disabled ? (
									plugin.tutorial
								) : (
									<a href={plugin.tutorial} target='_blank' rel='noreferrer'>
										{plugin.tutorial}
									</a>
								)}
							</div>
						)}
						{plugin.parameters.length > 0 && (
							<Groupbox title={t('parameters')} disabled={disabled}>
								<Form>
									{plugin.parameters.map((parameter, index) => (
										<Fragment key={`${version}-${index}`}>
											<Label disabled={disabled}>
												<Flex spaced centerV>
													{parameter.name}
													{parameter.description && (
														<TooltipInformation
															text={parameter.description}
															disabled={disabled}
														/>
													)}
												</Flex>
											</Label>
											<Value>
												<PluginParameterValue
													parameter={parameter}
													defaultParameter={
														parameter.defaultParameter ?? plugin.defaultParameters[index]
													}
													disabled={disabled}
													onUpdated={onParametersUpdated}
												/>
											</Value>
										</Fragment>
									))}
								</Form>
							</Groupbox>
						)}
						{plugin.commands.length > 0 && (
							<Groupbox title={t('commands')} disabled={disabled}>
								<Flex column spaced>
									<ul>
										{plugin.commands.map((command) => (
											<li key={command.id}>
												<b>
													{command.name}(
													{command.parameters.map((parameter) => parameter.name).join(', ')}
													):
												</b>{' '}
												{command.description}
											</li>
										))}
									</ul>
								</Flex>
							</Groupbox>
						)}
					</Flex>
				</Flex>
			)
		);
	},
);

PanelPluginDetails.displayName = 'PanelPluginDetails';

export default PanelPluginDetails;
