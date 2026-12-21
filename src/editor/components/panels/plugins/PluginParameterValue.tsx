/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { useRef, useState } from 'react';
import { DYNAMIC_VALUE_KIND, DYNAMIC_VALUE_OPTIONS_TYPE, INPUT_TYPE_WIDTH, JSONType } from '../../../common';
import { DynamicValue } from '../../../core/DynamicValue';
import { Model } from '../../../Editor';
import useStateBool from '../../../hooks/useStateBool';
import DynamicValueSelector from '../../DynamicValueSelector';
import DynamicValueSelectorExtra from '../../DynamicValueSelectorExtra';
import Flex from '../../Flex';
import PictureThumbnail from '../../PictureThumbnail';

const STRUCTURE_STYLE = { height: '150px' };

const isDatabaseKind = (kind: DYNAMIC_VALUE_KIND) =>
	(kind >= DYNAMIC_VALUE_KIND.CLASS && kind <= DYNAMIC_VALUE_KIND.MODEL) ||
	(kind >= DYNAMIC_VALUE_KIND.BARS && kind <= DYNAMIC_VALUE_KIND.SKYBOXES) ||
	(kind >= DYNAMIC_VALUE_KIND.MUSIC && kind <= DYNAMIC_VALUE_KIND.VIDEOS);

const isComplexKind = (kind: DYNAMIC_VALUE_KIND) =>
	kind === DYNAMIC_VALUE_KIND.CUSTOM_STRUCTURE ||
	kind === DYNAMIC_VALUE_KIND.CUSTOM_LIST ||
	kind === DYNAMIC_VALUE_KIND.VECTOR2 ||
	kind === DYNAMIC_VALUE_KIND.VECTOR3;

const getOptionsKind = (defaultKind: DYNAMIC_VALUE_KIND, currentKind: DYNAMIC_VALUE_KIND) => {
	let list: DYNAMIC_VALUE_KIND[];
	switch (defaultKind) {
		case DYNAMIC_VALUE_KIND.NUMBER:
		case DYNAMIC_VALUE_KIND.NUMBER_DECIMAL:
		case DYNAMIC_VALUE_KIND.TEXT:
		case DYNAMIC_VALUE_KIND.SWITCH:
			list = [defaultKind, DYNAMIC_VALUE_KIND.VARIABLE];
			break;
		case DYNAMIC_VALUE_KIND.VARIABLE:
			list = [DYNAMIC_VALUE_KIND.VARIABLE];
			break;
		default:
			list = isDatabaseKind(defaultKind)
				? [defaultKind, DYNAMIC_VALUE_KIND.NUMBER, DYNAMIC_VALUE_KIND.VARIABLE]
				: [defaultKind];
			break;
	}
	if (!list.includes(currentKind)) {
		list.push(currentKind);
	}
	return list;
};

const serialize = (value: DynamicValue) => {
	const json: JSONType = {};
	value.write(json);
	return JSON.stringify(json);
};

type Props = {
	parameter: Model.PluginParameter;
	defaultParameter?: Model.PluginDefaultParameter;
	disabled?: boolean;
	onUpdated?: () => void;
};

function PluginParameterValue({ parameter, defaultParameter, disabled = false, onUpdated }: Props) {
	const value = parameter.defaultValue;
	const defaultValue = defaultParameter?.defaultValue;

	const [kind, setKind] = useState(value.kind);
	const [, setTrigger] = useStateBool();
	const snapshot = useRef(serialize(value));

	const handleUpdated = () => {
		const current = serialize(value);
		if (current !== snapshot.current) {
			snapshot.current = current;
			onUpdated?.();
		}
	};

	const handleChangeKind = (k: DYNAMIC_VALUE_KIND) => {
		setKind(k);
		handleUpdated();
	};

	const handleChangeValue = () => {
		setTrigger((b) => !b);
		handleUpdated();
	};

	if (isComplexKind(value.kind)) {
		const isStructure =
			value.kind === DYNAMIC_VALUE_KIND.CUSTOM_STRUCTURE || value.kind === DYNAMIC_VALUE_KIND.CUSTOM_LIST;
		return (
			<Flex column style={isStructure ? STRUCTURE_STYLE : undefined}>
				<DynamicValueSelectorExtra
					value={value}
					kind={value.kind}
					disabled={disabled}
					onUpdated={handleUpdated}
				/>
			</Flex>
		);
	}

	const optionsKind = getOptionsKind(defaultValue?.kind ?? value.kind, kind);
	const item =
		kind >= DYNAMIC_VALUE_KIND.BARS && kind <= DYNAMIC_VALUE_KIND.SKYBOXES
			? Model.Base.getByID(DynamicValue.getDatabase(kind), value.value as number)
			: null;
	const picture = item instanceof Model.Picture && item.getPath() ? item : null;

	return (
		<Flex column spaced>
			<DynamicValueSelector
				value={value}
				optionsType={DYNAMIC_VALUE_OPTIONS_TYPE.PLUGIN_VALUE}
				optionsKind={optionsKind}
				disableDynamic={optionsKind.length === 1}
				min={defaultValue?.min ?? undefined}
				max={defaultValue?.max ?? undefined}
				disabled={disabled}
				onChangeKind={handleChangeKind}
				onChangeValue={handleChangeValue}
				inputWidthType={INPUT_TYPE_WIDTH.NORMAL}
			/>
			{picture && (
				<Flex>
					<PictureThumbnail picture={picture} width={256} height={128} scale={2} />
				</Flex>
			)}
		</Flex>
	);
}

export default PluginParameterValue;
