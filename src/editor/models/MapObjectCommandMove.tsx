/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import i18next from 'i18next';
import { ReactNode } from 'react';
import { BINDING, COMMAND_MOVE_KIND, DYNAMIC_VALUE_KIND, EVENT_COMMAND_KIND, ITERATOR, JSONType, Utils } from '../common';
import DialogMapObjectCommandMove from '../components/dialogs/models/DialogMapObjectCommandMove';
import { DynamicValue } from '../core/DynamicValue';
import { Project } from '../core/Project';
import { BindingType } from '../core/Serializable';
import { Base, DIALOG_OPTIONS } from './Base';
import { MapObjectCommand, MapObjectCommandType } from './MapObjectCommand';
import { Speed } from './Speed';

const { t } = i18next;
class MapObjectCommandMove extends Base {
	public static type = 'MapObjectCommandMove';

	public command!: MapObjectCommandType[];

	public static bindings: BindingType[] = [['command', 'command', undefined, BINDING.LIST_STRING]];

	static getBindings(additionnalBinding: BindingType[]) {
		return [...this.bindings, ...additionnalBinding];
	}

	static createMove(kind: COMMAND_MOVE_KIND) {
		const mapObjectCommand = new MapObjectCommandMove();
		mapObjectCommand.id = -1;
		mapObjectCommand.name = '';
		mapObjectCommand.command = [kind];
		return mapObjectCommand;
	}

	getKind(): COMMAND_MOVE_KIND {
		return Number(this.command[0]);
	}

	initialize(list: MapObjectCommandType[], iterator: ITERATOR) {
		this.id = -1;
		this.name = '';
		const kind = list[iterator.i++] as COMMAND_MOVE_KIND;
		this.command = [kind];
		let j = 1;
		switch (kind) {
			case COMMAND_MOVE_KIND.MOVE_NORTH:
			case COMMAND_MOVE_KIND.MOVE_SOUTH:
			case COMMAND_MOVE_KIND.MOVE_WEST:
			case COMMAND_MOVE_KIND.MOVE_EAST:
			case COMMAND_MOVE_KIND.MOVE_NORTH_WEST:
			case COMMAND_MOVE_KIND.MOVE_NORTH_EAST:
			case COMMAND_MOVE_KIND.MOVE_SOUTH_WEST:
			case COMMAND_MOVE_KIND.MOVE_SOUTH_EAST:
			case COMMAND_MOVE_KIND.MOVE_RANDOM:
			case COMMAND_MOVE_KIND.MOVE_HERO:
			case COMMAND_MOVE_KIND.MOVE_OPPOSITE_HERO:
			case COMMAND_MOVE_KIND.MOVE_FRONT:
			case COMMAND_MOVE_KIND.MOVE_BACK: {
				const start = iterator.i;
				if (list[iterator.i++] === 2) {
					DynamicValue.createCommand(list, iterator);
				}
				this.command.push(...list.slice(start, iterator.i));
				return;
			}
			case COMMAND_MOVE_KIND.CHANGE_GRAPHICS:
				j = 10;
				break;
			case COMMAND_MOVE_KIND.UPDATE_TRANSFORMATIONS: {
				const start = iterator.i;
				iterator.i += 14;
				for (let k = 0; k < 14; k++) {
					DynamicValue.createCommand(list, iterator);
				}
				iterator.i++;
				this.command.push(...list.slice(start, iterator.i));
				return;
			}
			case COMMAND_MOVE_KIND.JUMP: {
				const start = iterator.i;
				iterator.i++;
				for (let k = 0; k < 7; k++) {
					DynamicValue.createCommand(list, iterator);
				}
				if (list[iterator.i] === 'pixels') {
					iterator.i++;
					for (let k = 0; k < 2; k++) {
						DynamicValue.createCommand(list, iterator);
					}
				}
				this.command.push(...list.slice(start, iterator.i));
				return;
			}
			case COMMAND_MOVE_KIND.TURN_NORTH:
			case COMMAND_MOVE_KIND.TURN_SOUTH:
			case COMMAND_MOVE_KIND.TURN_WEST:
			case COMMAND_MOVE_KIND.TURN_EAST:
			case COMMAND_MOVE_KIND.TURN_90_RIGHT:
			case COMMAND_MOVE_KIND.TURN_90_LEFT:
			case COMMAND_MOVE_KIND.LOOK_AT_HERO:
			case COMMAND_MOVE_KIND.LOOK_AT_HERO_OPPOSITE:
				j = 0;
				break;
			case COMMAND_MOVE_KIND.CHANGE_SPEED:
			case COMMAND_MOVE_KIND.CHANGE_ANIMATION_SPEED:
			case COMMAND_MOVE_KIND.CHANGE_FREQUENCY:
				j = 3;
				break;
			case COMMAND_MOVE_KIND.MOVE_ANIMATION:
			case COMMAND_MOVE_KIND.STOP_ANIMATION:
			case COMMAND_MOVE_KIND.CLIMB_ANIMATION:
			case COMMAND_MOVE_KIND.FIX_DIRECTION:
			case COMMAND_MOVE_KIND.THROUGH:
			case COMMAND_MOVE_KIND.SET_WITH_CAMERA:
			case COMMAND_MOVE_KIND.PIXEL_OFFSET:
			case COMMAND_MOVE_KIND.KEEP_POSITION:
			case COMMAND_MOVE_KIND.WAIT:
				j = 2;
				break;
			case COMMAND_MOVE_KIND.PLAY_SOUND:
				j = 12;
				break;
			case COMMAND_MOVE_KIND.SCRIPT:
				j = Utils.numToBool(Number(list[iterator.i])) ? 3 : 2;
				break;
		}
		for (let k = 0; k < j; k++) {
			this.command.push(list[iterator.i++]);
		}
		if (kind === COMMAND_MOVE_KIND.CHANGE_GRAPHICS && list[iterator.i] === 'indices') {
			this.command.push(list[iterator.i++]);
			for (let k = 0; k < 2; k++) {
				const isDynamic = list[iterator.i++] as number;
				this.command.push(isDynamic);
				if (Utils.numToBool(isDynamic)) {
					const start = iterator.i;
					DynamicValue.createCommand(list, iterator);
					this.command.push(...list.slice(start, iterator.i));
				}
			}
		}
	}

	getDialog(options: DIALOG_OPTIONS): ReactNode {
		return <DialogMapObjectCommandMove {...options} />;
	}

	toString(): string {
		let str = '> ';
		const kind = this.getKind();
		const iterator = Utils.generateIterator();
		iterator.i++;
		switch (kind) {
			case COMMAND_MOVE_KIND.MOVE_NORTH:
			case COMMAND_MOVE_KIND.MOVE_SOUTH:
			case COMMAND_MOVE_KIND.MOVE_WEST:
			case COMMAND_MOVE_KIND.MOVE_EAST:
			case COMMAND_MOVE_KIND.MOVE_NORTH_WEST:
			case COMMAND_MOVE_KIND.MOVE_NORTH_EAST:
			case COMMAND_MOVE_KIND.MOVE_SOUTH_WEST:
			case COMMAND_MOVE_KIND.MOVE_SOUTH_EAST:
			case COMMAND_MOVE_KIND.MOVE_RANDOM:
			case COMMAND_MOVE_KIND.MOVE_HERO:
			case COMMAND_MOVE_KIND.MOVE_OPPOSITE_HERO:
			case COMMAND_MOVE_KIND.MOVE_FRONT:
			case COMMAND_MOVE_KIND.MOVE_BACK: {
				const squareStepKind = this.command[iterator.i++];
				let pixels: DynamicValue | null = null;
				if (squareStepKind === 2) {
					pixels = new DynamicValue();
					pixels.updateCommand(this.command, iterator);
				}
				let direction = '';
				switch (kind) {
					case COMMAND_MOVE_KIND.MOVE_NORTH:
						direction = t('north');
						break;
					case COMMAND_MOVE_KIND.MOVE_SOUTH:
						direction = t('south');
						break;
					case COMMAND_MOVE_KIND.MOVE_WEST:
						direction = t('west');
						break;
					case COMMAND_MOVE_KIND.MOVE_EAST:
						direction = t('east');
						break;
					case COMMAND_MOVE_KIND.MOVE_NORTH_WEST:
						direction = t('north.west');
						break;
					case COMMAND_MOVE_KIND.MOVE_NORTH_EAST:
						direction = t('north.east');
						break;
					case COMMAND_MOVE_KIND.MOVE_SOUTH_WEST:
						direction = t('south.west');
						break;
					case COMMAND_MOVE_KIND.MOVE_SOUTH_EAST:
						direction = t('south.east');
						break;
					case COMMAND_MOVE_KIND.MOVE_RANDOM:
						direction = t('random').toLowerCase();
						break;
					case COMMAND_MOVE_KIND.MOVE_HERO:
						direction = t('hero').toLowerCase();
						break;
					case COMMAND_MOVE_KIND.MOVE_OPPOSITE_HERO:
						direction = t('opposite.hero').toLowerCase();
						break;
					case COMMAND_MOVE_KIND.MOVE_FRONT:
						direction = t('front').toLowerCase();
						break;
					case COMMAND_MOVE_KIND.MOVE_BACK:
						direction = t('back').toLowerCase();
						break;
				}
				const amount = pixels
					? `${t('move.of')} ${pixels.toString()}${t('px')}`
					: `${t('move.1')} ${t(squareStepKind === 0 ? 'square' : 'step').toLowerCase()}`;
				str += `${amount} ${t('to').toLowerCase()} ${direction.toLowerCase()}`;
				break;
			}
			case COMMAND_MOVE_KIND.JUMP: {
				const squareStep = t(this.command[iterator.i++] === 0 ? 'square' : 'step');
				const x = new DynamicValue();
				x.updateCommand(this.command, iterator);
				const y = new DynamicValue();
				y.updateCommand(this.command, iterator);
				const yp = new DynamicValue();
				yp.updateCommand(this.command, iterator);
				const z = new DynamicValue();
				z.updateCommand(this.command, iterator);
				const peakY = new DynamicValue();
				peakY.updateCommand(this.command, iterator);
				const peakYp = new DynamicValue();
				peakYp.updateCommand(this.command, iterator);
				const time = new DynamicValue();
				time.updateCommand(this.command, iterator);
				let xPixels = '';
				let zPixels = '';
				if (this.command[iterator.i++] === 'pixels') {
					const xPixel = new DynamicValue();
					xPixel.updateCommand(this.command, iterator);
					const zPixel = new DynamicValue();
					zPixel.updateCommand(this.command, iterator);
					xPixels = `, X+:${xPixel.toString()}`;
					zPixels = `, Z+:${zPixel.toString()}`;
				}
				str += `${t(
					'jump',
				)} ${squareStep.toLowerCase()} X:${x.toString()}${xPixels}, Y:${y.toString()}, Y+:${yp.toString()}, Z:${z.toString()}${zPixels}, ${t(
					'peak',
				)} Y:${peakY.toString()}, Y+:${peakYp.toString()} ${t('time')}:${time.toString()}${i18next
					.t('seconds')
					.toLowerCase()}`;
				break;
			}
			case COMMAND_MOVE_KIND.TURN_NORTH:
				str += t('turn.north');
				break;
			case COMMAND_MOVE_KIND.TURN_SOUTH:
				str += t('turn.south');
				break;
			case COMMAND_MOVE_KIND.TURN_WEST:
				str += t('turn.west');
				break;
			case COMMAND_MOVE_KIND.TURN_EAST:
				str += t('turn.east');
				break;
			case COMMAND_MOVE_KIND.TURN_90_LEFT:
				str += t('turn.90.left');
				break;
			case COMMAND_MOVE_KIND.TURN_90_RIGHT:
				str += t('turn.90.right');
				break;
			case COMMAND_MOVE_KIND.LOOK_AT_HERO:
				str += t('look.at.hero');
				break;
			case COMMAND_MOVE_KIND.LOOK_AT_HERO_OPPOSITE:
				str += t('look.at.hero.opposite');
				break;
			case COMMAND_MOVE_KIND.CHANGE_SPEED:
			case COMMAND_MOVE_KIND.CHANGE_ANIMATION_SPEED:
			case COMMAND_MOVE_KIND.CHANGE_FREQUENCY: {
				let permanent = '';
				if (Utils.initializeBoolCommand(this.command, iterator)) {
					permanent = `[${t('permanent')}]`;
				}
				const value = new DynamicValue();
				value.updateCommand(this.command, iterator);
				switch (kind) {
					case COMMAND_MOVE_KIND.CHANGE_SPEED:
						str += t('change.speed');
						break;
					case COMMAND_MOVE_KIND.CHANGE_ANIMATION_SPEED:
						str += t('change.animation.speed');
						break;
					case COMMAND_MOVE_KIND.CHANGE_FREQUENCY:
						str += t('change.frequency');
						break;
				}
				str += `: ${
					kind === COMMAND_MOVE_KIND.CHANGE_ANIMATION_SPEED &&
					value.kind === DYNAMIC_VALUE_KIND.DATABASE &&
					value.value === Speed.SAME_AS_MOVE_SPEED_ID
						? t('same.as.move.speed')
						: value.toString()
				} ${permanent}`;
				break;
			}
			case COMMAND_MOVE_KIND.MOVE_ANIMATION:
			case COMMAND_MOVE_KIND.STOP_ANIMATION:
			case COMMAND_MOVE_KIND.CLIMB_ANIMATION:
			case COMMAND_MOVE_KIND.FIX_DIRECTION:
			case COMMAND_MOVE_KIND.THROUGH:
			case COMMAND_MOVE_KIND.SET_WITH_CAMERA:
			case COMMAND_MOVE_KIND.PIXEL_OFFSET:
			case COMMAND_MOVE_KIND.KEEP_POSITION: {
				const options: string[] = [Utils.initializeBoolCommand(this.command, iterator) ? 'ON' : 'OFF'];
				if (Utils.initializeBoolCommand(this.command, iterator)) {
					options.push(t('permanent').toLowerCase());
				}
				let name = '';
				switch (kind) {
					case COMMAND_MOVE_KIND.MOVE_ANIMATION:
						name = 'move.animation';
						break;
					case COMMAND_MOVE_KIND.STOP_ANIMATION:
						name = 'stop.animation';
						break;
					case COMMAND_MOVE_KIND.CLIMB_ANIMATION:
						name = 'climb.animation';
						break;
					case COMMAND_MOVE_KIND.FIX_DIRECTION:
						name = 'direction.fix';
						break;
					case COMMAND_MOVE_KIND.THROUGH:
						name = 'through';
						break;
					case COMMAND_MOVE_KIND.SET_WITH_CAMERA:
						name = 'set.with.camera';
						break;
					case COMMAND_MOVE_KIND.PIXEL_OFFSET:
						name = 'pixel.offset';
						break;
					case COMMAND_MOVE_KIND.KEEP_POSITION:
						name = 'keep.position';
						break;
				}
				str += `${t(name)} [${options.join(',')}]`;
				break;
			}
			case COMMAND_MOVE_KIND.CHANGE_GRAPHICS: {
				let permanent = '';
				if (Utils.initializeBoolCommand(this.command, iterator)) {
					permanent = `[${t('permanent')}]`;
				}
				iterator.i += 2;
				const value = new DynamicValue();
				value.updateCommand(this.command, iterator, true);
				str += `${t('change.graphics')} ${t('id')}:${value.toString()} ${permanent}`;
				break;
			}
			case COMMAND_MOVE_KIND.UPDATE_TRANSFORMATIONS: {
				const permanent = Utils.initializeBoolCommand(this.command, iterator);
				const selected = Array.from({ length: 13 }, () => Utils.initializeBoolCommand(this.command, iterator));
				for (let i = 0; i < 14; i++) {
					const value = new DynamicValue();
					value.updateCommand(this.command, iterator);
				}
				str += `${t('update.transformations')} (${selected.filter(Boolean).length}) ${permanent ? `[${t('permanent')}]` : ''}`;
				break;
			}
			case COMMAND_MOVE_KIND.WAIT:
			case COMMAND_MOVE_KIND.PLAY_SOUND:
			case COMMAND_MOVE_KIND.SCRIPT: {
				const list = this.command.slice(1);
				let commandKind = EVENT_COMMAND_KIND.NONE;
				switch (kind) {
					case COMMAND_MOVE_KIND.WAIT:
						commandKind = EVENT_COMMAND_KIND.WAIT;
						break;
					case COMMAND_MOVE_KIND.PLAY_SOUND:
						commandKind = EVENT_COMMAND_KIND.PLAY_SOUND;
						break;
					case COMMAND_MOVE_KIND.SCRIPT:
						commandKind = EVENT_COMMAND_KIND.SCRIPT;
						break;
				}
				const command = MapObjectCommand.createCommand(commandKind, list);
				const commandName = MapObjectCommand.getCommandName(command.kind, command.command);
				const newIterator = Utils.generateIterator();
				const parameters = Project.current!.currentMapObjectParameters;
				const properties = Project.current!.currentMapObjectProperties.map((node) => node.content);
				str += `${commandName}: ${
					this.toStringCommand(command).apply(command, [newIterator, parameters, properties])[0]
				}`;
				break;
			}
		}
		return str;
	}

	toStringCommand(command: MapObjectCommand) {
		switch (command.kind) {
			case EVENT_COMMAND_KIND.WAIT:
				return command.toStringWait;
			case EVENT_COMMAND_KIND.PLAY_SOUND:
				return command.toStringPlaySong;
			case EVENT_COMMAND_KIND.SCRIPT:
				return command.toStringScript;
			default:
				return command.toStringWait;
		}
	}

	copy(command: MapObjectCommandMove): void {
		this.command = [...(command.command ?? [])];
	}

	read(json: JSONType, additionnalBinding: BindingType[] = []) {
		super.read(json, MapObjectCommandMove.getBindings(additionnalBinding));
		this.command = this.command ?? [];
	}

	write(json: JSONType, additionnalBinding: BindingType[] = []) {
		super.write(json, MapObjectCommandMove.getBindings(additionnalBinding));
	}
}

export { MapObjectCommandMove };
