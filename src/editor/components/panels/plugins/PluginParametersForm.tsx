/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { Fragment } from 'react';
import { Model } from '../../../Editor';
import Flex from '../../Flex';
import Form, { Label, Value } from '../../Form';
import TooltipInformation from '../../TooltipInformation';
import PluginParameterValue from './PluginParameterValue';

type Props = {
	parameters: Model.PluginParameter[];
	defaultParameters: Model.PluginDefaultParameter[];
	version?: number;
	disabled?: boolean;
	onUpdated?: () => void;
};

function PluginParametersForm({ parameters, defaultParameters, version = 0, disabled = false, onUpdated }: Props) {
	return (
		<Form>
			{parameters.map((parameter, index) => (
				<Fragment key={`${version}-${index}`}>
					<Label disabled={disabled}>
						<Flex spaced centerV>
							{parameter.name}
							{parameter.description && (
								<TooltipInformation text={parameter.description} disabled={disabled} />
							)}
						</Flex>
					</Label>
					<Value>
						<PluginParameterValue
							parameter={parameter}
							defaultParameter={parameter.defaultParameter ?? defaultParameters[index]}
							disabled={disabled}
							onUpdated={onUpdated}
						/>
					</Value>
				</Fragment>
			))}
		</Form>
	);
}

export default PluginParametersForm;
