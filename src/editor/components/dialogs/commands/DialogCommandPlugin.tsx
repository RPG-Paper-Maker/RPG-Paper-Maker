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
import { useDispatch } from 'react-redux';
import { Utils } from '../../../common';
import { DynamicValue } from '../../../core/DynamicValue';
import { Node } from '../../../core/Node';
import { Model } from '../../../Editor';
import { MapObjectCommandType } from '../../../models';
import { showWarning } from '../../../store';
import Flex from '../../Flex';
import Groupbox from '../../Groupbox';
import Tree from '../../Tree';
import Dialog, { Z_INDEX_LEVEL } from '../Dialog';
import FooterCancelOK from '../footers/FooterCancelOK';
import { CommandProps } from '../models';

type Props = CommandProps & {
	pluginID?: number;
	pluginCommandID?: number;
};

function DialogCommandPlugin({
	commandKind,
	setIsOpen,
	list,
	pluginID: initialPluginID,
	pluginCommandID: initialCommandID,
	onAccept,
	onReject,
}: Props) {
	const { t } = useTranslation();

	const [pluginID, setPluginID] = useState(-1);
	const [commandID, setCommandID] = useState(-1);
	const [parameters, setParameters] = useState<Node[]>([]);

	const dispatch = useDispatch();

	const { plugin, command } = Model.Plugin.getPluginCommand(pluginID, commandID);
	const disabledParameters = parameters.length === 0;

	const initialize = () => {
		let pid = initialPluginID ?? -1;
		let cid = initialCommandID ?? -1;
		const defaultValues: DynamicValue[] = [];
		if (initialPluginID === undefined && list && list.length >= 2) {
			const iterator = Utils.generateIterator();
			pid = list[iterator.i++] as number;
			cid = list[iterator.i++] as number;
			while (iterator.i + 1 < list.length) {
				const v = new DynamicValue();
				v.updateCommand(list, iterator);
				defaultValues.push(v);
			}
		}
		setPluginID(pid);
		setCommandID(cid);
		setParameters(
			Node.createList(
				Model.Plugin.getPluginCommand(pid, cid).command?.parameters?.map((p, index) => {
					const param = new Model.PluginParameter();
					param.copy(p as Model.PluginParameter);
					param.defaultParameter = param.clone();
					if (defaultValues[index]) {
						param.defaultValue.copy(defaultValues[index]);
					}
					return param;
				}) ?? [],
			),
		);
	};

	const handleAccept = async () => {
		if (!command) {
			dispatch(showWarning('You have to select a command to execute.'));
			return;
		}
		setIsOpen(false);
		const newList: MapObjectCommandType[] = [pluginID, commandID];
		for (const node of parameters) {
			const parameter = node.content as Model.PluginParameter;
			parameter.defaultValue.getCommand(newList);
		}
		onAccept(Model.MapObjectCommand.createCommand(commandKind, newList));
	};

	const handleReject = async () => {
		setIsOpen(false);
		onReject();
	};

	useLayoutEffect(() => {
		initialize();
	}, []);

	return (
		<Dialog
			title={command ? `${plugin!.name} - ${command.name}...` : `${t('plugin')}...`}
			isOpen
			footer={<FooterCancelOK onCancel={handleReject} onOK={handleAccept} />}
			onClose={handleReject}
			initialWidth='600px'
			initialHeight='500px'
			zIndex={Z_INDEX_LEVEL.LAYER_TWO}
		>
			<Flex column spacedLarge fillWidth fillHeight>
				{command?.description && <Flex className='textSmallDetail'>{command.description}</Flex>}
				<Flex one>
					<Groupbox title={t('parameters')} disabled={disabledParameters} fillWidth>
						<Tree
							constructorType={Model.PluginParameter}
							list={parameters}
							disabled={disabledParameters}
							cannotAdd
							cannotDelete
							cannotDragDrop
							byIndex
						/>
					</Groupbox>
				</Flex>
			</Flex>
		</Dialog>
	);
}

export default DialogCommandPlugin;
