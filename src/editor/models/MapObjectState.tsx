/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { ReactNode } from 'react';
import {
	BINDING,
	Constants,
	DYNAMIC_VALUE_KIND,
	ELEMENT_MAP_KIND,
	JSONType,
	OBJECT_MOVING_KIND,
	STATE_OVERRIDE_GROUP,
} from '../common';
import DialogMapObjectState from '../components/dialogs/models/DialogMapObjectState';
import { DynamicValue } from '../core/DynamicValue';
import { Project } from '../core/Project';
import { Rectangle } from '../core/Rectangle';
import { BindingType } from '../core/Serializable';
import { Base, DIALOG_OPTIONS } from './Base';
import { MapObjectCommand } from './MapObjectCommand';
import { MapObjectLight } from './MapObjectLight';

class MapObjectState extends Base {
	public static type = 'MapObjectState';
	public graphicsKind!: ELEMENT_MAP_KIND;
	public graphicsID!: number;
	public graphicsIndexX!: number;
	public graphicsIndexY!: number;
	public rectTileset?: Rectangle;
	public layer!: DynamicValue;
	public objectMovingKind!: OBJECT_MOVING_KIND;
	public eventCommandRoute!: MapObjectCommand | null;
	public speedID!: number;
	public animationSpeedID!: number;
	public frequencyID!: number;
	public moveAnimation!: boolean;
	public stopAnimation!: boolean;
	public climbAnimation!: boolean;
	public directionFix!: boolean;
	public through!: boolean;
	public setWithCamera!: boolean;
	public pixelOffset!: boolean;
	public keepPosition!: boolean;
	public eventCommandDetection!: MapObjectCommand | null;
	public centerX!: DynamicValue;
	public centerZ!: DynamicValue;
	public angleX!: DynamicValue;
	public angleY!: DynamicValue;
	public angleZ!: DynamicValue;
	public scaleX!: DynamicValue;
	public scaleY!: DynamicValue;
	public scaleZ!: DynamicValue;
	public opacity!: DynamicValue;
	public lights!: MapObjectLight[];
	public overrides: STATE_OVERRIDE_GROUP[] = [...Constants.ALL_STATE_OVERRIDE_GROUPS];

	public static bindings: BindingType[] = [
		['graphicsKind', 'gk', undefined, BINDING.NUMBER],
		['graphicsID', 'gid', undefined, BINDING.NUMBER],
		['graphicsIndexX', 'x', undefined, BINDING.NUMBER],
		['graphicsIndexY', 'y', undefined, BINDING.NUMBER],
		['rectTileset', 'rt', undefined, BINDING.RECTANGLE],
		['layer', 'layer', DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 1), BINDING.DYNAMIC_VALUE, DynamicValue],
		['objectMovingKind', 'omk', OBJECT_MOVING_KIND.FIX, BINDING.NUMBER],
		['eventCommandRoute', 'ecr', null, BINDING.OBJECT, MapObjectCommand],
		['speedID', 's', 1, BINDING.NUMBER],
		['animationSpeedID', 'asp', -1, BINDING.NUMBER],
		['frequencyID', 'f', 1, BINDING.NUMBER],
		['moveAnimation', 'move', undefined, BINDING.BOOLEAN],
		['stopAnimation', 'stop', undefined, BINDING.BOOLEAN],
		['climbAnimation', 'climb', undefined, BINDING.BOOLEAN],
		['directionFix', 'dir', undefined, BINDING.BOOLEAN],
		['through', 'through', undefined, BINDING.BOOLEAN],
		['setWithCamera', 'cam', undefined, BINDING.BOOLEAN],
		['pixelOffset', 'pix', undefined, BINDING.BOOLEAN],
		['keepPosition', 'pos', undefined, BINDING.BOOLEAN],
		['eventCommandDetection', 'ecd', null, BINDING.OBJECT, MapObjectCommand],
		[
			'centerX',
			'cx',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 50),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'centerZ',
			'cz',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 50),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'angleX',
			'ax',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 0),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'angleY',
			'ay',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 0),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'angleZ',
			'az',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 0),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'scaleX',
			'sx',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 1),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'scaleY',
			'sy',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 1),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'scaleZ',
			'sz',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 1),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'opacity',
			'o',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 1),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		['lights', 'l', [], BINDING.LIST, MapObjectLight],
	];

	static getBindings(additionnalBinding: BindingType[]) {
		return [...this.bindings, ...additionnalBinding];
	}

	static create(id: number, name: string) {
		const object = new MapObjectState();
		object.id = id;
		object.name = name;
		return object;
	}

	applyDefault(additionnalBinding: BindingType[] = []) {
		super.applyDefault(MapObjectState.getBindings(additionnalBinding));
		this.overrides = [];
	}

	initialize() {
		const firstState = Project.current!.commonEvents.defaultObject.states[0];
		if (firstState) {
			const id = this.id;
			const name = this.name;
			this.copy(firstState);
			this.id = id;
			this.name = name;
		}
		this.overrides = [];
	}

	isOverridden(group: STATE_OVERRIDE_GROUP): boolean {
		return this.overrides.includes(group);
	}

	addOverride(group: STATE_OVERRIDE_GROUP) {
		if (!this.isOverridden(group)) {
			this.overrides.push(group);
		}
	}

	removeOverride(group: STATE_OVERRIDE_GROUP) {
		this.overrides = this.overrides.filter((g) => g !== group);
	}

	getCommonState(): Base | null {
		return Base.getByID(Project.current!.commonEvents.states, this.id);
	}

	getName(): string {
		return this.getCommonState()?.name || '???';
	}

	getDialog(options: DIALOG_OPTIONS): ReactNode {
		return <DialogMapObjectState {...options} />;
	}

	copy(state: MapObjectState, additionnalBinding: BindingType[] = []): void {
		super.copy(state, MapObjectState.getBindings(additionnalBinding));
		this.overrides = [...state.overrides];
	}

	read(json: JSONType, additionnalBinding: BindingType[] = []) {
		super.read(json, MapObjectState.getBindings(additionnalBinding));
		this.overrides = Array.isArray(json.ov)
			? (json.ov as STATE_OVERRIDE_GROUP[]).filter((group) => Constants.ALL_STATE_OVERRIDE_GROUPS.includes(group))
			: [...Constants.ALL_STATE_OVERRIDE_GROUPS];
	}

	write(json: JSONType, additionnalBinding: BindingType[] = []) {
		super.write(json, MapObjectState.getBindings(additionnalBinding));
		json.ov = [...this.overrides];
	}
}

export { MapObjectState };
