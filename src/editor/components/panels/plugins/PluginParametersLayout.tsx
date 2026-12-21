/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { CSSProperties, ReactNode, useMemo } from 'react';
import {
	PLUGIN_LAYOUT_KIND,
	PluginLayoutNode,
	ResolvedPluginLayoutNode,
	resolvePluginLayout,
} from '../../../core/PluginLayout';
import { Model } from '../../../Editor';
import Groupbox from '../../Groupbox';
import PluginParametersForm from './PluginParametersForm';
import '../../../styles/PluginLayout.css';

type Props = {
	parameters: Model.PluginParameter[];
	defaultParameters: Model.PluginDefaultParameter[];
	layout: PluginLayoutNode[] | null;
	version?: number;
	disabled?: boolean;
	onUpdated?: () => void;
};

function PluginParametersLayout({ parameters, defaultParameters, layout, version = 0, disabled, onUpdated }: Props) {
	const resolved = useMemo(() => resolvePluginLayout(layout, parameters), [layout, parameters, version]);

	const renderNodes = (nodes: ResolvedPluginLayoutNode[], key: string): ReactNode[] =>
		nodes.map((node, index) => renderNode(node, `${key}-${index}`));

	const renderNode = (node: ResolvedPluginLayoutNode, key: string): ReactNode => {
		switch (node.kind) {
			case PLUGIN_LAYOUT_KIND.FORM:
			case PLUGIN_LAYOUT_KIND.PARAMETER: {
				const indexes = node.parameters ?? [];
				if (indexes.length === 0) {
					return null;
				}
				return (
					<div key={key} className='pluginLayoutForm'>
						<PluginParametersForm
							parameters={indexes.map((i) => parameters[i])}
							defaultParameters={indexes.map(
								(i) => parameters[i].defaultParameter ?? defaultParameters[i],
							)}
							version={version}
							disabled={disabled}
							onUpdated={onUpdated}
						/>
					</div>
				);
			}
			case PLUGIN_LAYOUT_KIND.ROW:
				return (
					<div key={key} className='pluginLayoutRow'>
						{renderNodes(node.children ?? [], key)}
					</div>
				);
			case PLUGIN_LAYOUT_KIND.GRID:
				return (
					<div
						key={key}
						className='pluginLayoutGrid'
						style={{ '--plugin-layout-columns': node.columns ?? 2 } as CSSProperties}
					>
						{(node.children ?? []).map((child, index) => (
							<div key={`${key}-${index}`} className='pluginLayoutGridItem'>
								{renderNode(child, `${key}-${index}`)}
							</div>
						))}
					</div>
				);
			case PLUGIN_LAYOUT_KIND.GROUPBOX:
				return (
					<div key={key} className='pluginLayoutGroupbox'>
						<Groupbox title={node.title} disabled={disabled} fillWidth>
							<div className='pluginLayoutColumn'>{renderNodes(node.children ?? [], key)}</div>
						</Groupbox>
					</div>
				);
			default:
				return null;
		}
	};

	return <div className='pluginLayoutColumn'>{renderNodes(resolved, `${version}`)}</div>;
}

export default PluginParametersLayout;
