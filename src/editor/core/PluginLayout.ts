/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

export enum PLUGIN_LAYOUT_KIND {
	FORM = 'form',
	ROW = 'row',
	GRID = 'grid',
	GROUPBOX = 'groupbox',
	PARAMETER = 'parameter',
}

export const isPluginLayoutParameterList = (kind: PLUGIN_LAYOUT_KIND) =>
	kind === PLUGIN_LAYOUT_KIND.FORM || kind === PLUGIN_LAYOUT_KIND.PARAMETER;

export type PluginLayoutNode<T = string> = {
	kind: PLUGIN_LAYOUT_KIND;
	parameters?: T[];
	children?: PluginLayoutNode<T>[];
	title?: string;
	columns?: number;
};

export type ResolvedPluginLayoutNode = PluginLayoutNode<number>;

type NamedParameter = { name: string };

const getContainerProperties = <T>(node: PluginLayoutNode<T>) => ({
	kind: node.kind,
	...(node.kind === PLUGIN_LAYOUT_KIND.GRID ? { columns: node.columns } : {}),
	...(node.kind === PLUGIN_LAYOUT_KIND.GROUPBOX ? { title: node.title } : {}),
});

export const PLUGIN_LAYOUT_COLUMN_WIDTH = 420;
export const PLUGIN_LAYOUT_COLUMN_GAP = 20;
export const PLUGIN_LAYOUT_MAX_GRID_COLUMNS = 6;

export const getPluginLayoutWidthForColumns = (columns: number) =>
	columns * PLUGIN_LAYOUT_COLUMN_WIDTH + (columns - 1) * PLUGIN_LAYOUT_COLUMN_GAP;

export const createPluginLayoutNode = (kind: PLUGIN_LAYOUT_KIND): ResolvedPluginLayoutNode => {
	switch (kind) {
		case PLUGIN_LAYOUT_KIND.FORM:
			return { kind, parameters: [] };
		case PLUGIN_LAYOUT_KIND.GRID:
			return { kind, columns: 2, children: [] };
		case PLUGIN_LAYOUT_KIND.GROUPBOX:
			return { kind, title: '', children: [] };
		default:
			return { kind, children: [] };
	}
};

export const getDefaultPluginLayoutIndexes = (count: number): ResolvedPluginLayoutNode[] => [
	{ kind: PLUGIN_LAYOUT_KIND.FORM, parameters: Array.from({ length: count }, (_, i) => i) },
];

const findLastForm = (nodes: ResolvedPluginLayoutNode[]): ResolvedPluginLayoutNode | null => {
	for (let i = nodes.length - 1; i >= 0; i--) {
		const node = nodes[i];
		if (node.kind === PLUGIN_LAYOUT_KIND.FORM) {
			return node;
		}
		const found = findLastForm(node.children ?? []);
		if (found) {
			return found;
		}
	}
	return null;
};

export const resolvePluginLayout = (
	layout: PluginLayoutNode[] | null,
	parameters: NamedParameter[],
): ResolvedPluginLayoutNode[] => {
	if (!layout) {
		return getDefaultPluginLayoutIndexes(parameters.length);
	}
	const placed = new Set<number>();
	const resolveNodes = (nodes: PluginLayoutNode[]): ResolvedPluginLayoutNode[] =>
		nodes.flatMap((node): ResolvedPluginLayoutNode[] => {
			if (isPluginLayoutParameterList(node.kind)) {
				const indexes: number[] = [];
				for (const name of node.parameters ?? []) {
					const index = parameters.findIndex((p, i) => p.name === name && !placed.has(i));
					if (index !== -1) {
						placed.add(index);
						indexes.push(index);
					}
				}
				if (node.kind === PLUGIN_LAYOUT_KIND.PARAMETER && indexes.length === 0) {
					return [];
				}
				return [{ kind: node.kind, parameters: indexes }];
			}
			return [{ ...getContainerProperties(node), children: resolveNodes(node.children ?? []) }];
		});
	const resolved = resolveNodes(layout);
	const missing = parameters.map((_, i) => i).filter((i) => !placed.has(i));
	if (missing.length > 0) {
		const lastForm = findLastForm(resolved);
		if (lastForm) {
			lastForm.parameters!.push(...missing);
		} else {
			resolved.push({ kind: PLUGIN_LAYOUT_KIND.FORM, parameters: missing });
		}
	}
	return resolved;
};

export const indexesToPluginLayout = (
	nodes: ResolvedPluginLayoutNode[],
	parameters: NamedParameter[],
): PluginLayoutNode[] =>
	nodes.map((node) =>
		isPluginLayoutParameterList(node.kind)
			? { kind: node.kind, parameters: (node.parameters ?? []).map((index) => parameters[index].name) }
			: { ...getContainerProperties(node), children: indexesToPluginLayout(node.children ?? [], parameters) },
	);

export const getPluginLayoutColumns = (nodes: ResolvedPluginLayoutNode[]): number =>
	nodes.reduce((max, node) => {
		const children = getPluginLayoutColumns(node.children ?? []);
		switch (node.kind) {
			case PLUGIN_LAYOUT_KIND.FORM:
			case PLUGIN_LAYOUT_KIND.PARAMETER:
				return Math.max(max, (node.parameters ?? []).length > 0 ? 1 : 0);
			case PLUGIN_LAYOUT_KIND.ROW:
				return Math.max(
					max,
					(node.children ?? []).reduce((sum, child) => sum + getPluginLayoutColumns([child]), 0),
				);
			case PLUGIN_LAYOUT_KIND.GRID:
				return Math.max(max, Math.min(node.columns ?? 1, (node.children ?? []).length) * Math.max(1, children));
			default:
				return Math.max(max, children);
		}
	}, 0);

export const readPluginLayout = (json: unknown): PluginLayoutNode[] | null => {
	if (!Array.isArray(json)) {
		return null;
	}
	const kinds = Object.values(PLUGIN_LAYOUT_KIND) as string[];
	const readNodes = (list: unknown[]): PluginLayoutNode[] =>
		list
			.filter(
				(item): item is PluginLayoutNode =>
					!!item && typeof item === 'object' && kinds.includes((item as PluginLayoutNode).kind),
			)
			.map((item) => {
				switch (item.kind) {
					case PLUGIN_LAYOUT_KIND.FORM:
						return {
							kind: item.kind,
							parameters: Array.isArray(item.parameters)
								? item.parameters.filter((name) => typeof name === 'string')
								: [],
						};
					case PLUGIN_LAYOUT_KIND.PARAMETER:
						return {
							kind: item.kind,
							parameters: Array.isArray(item.parameters)
								? item.parameters.filter((name) => typeof name === 'string').slice(0, 1)
								: [],
						};
					case PLUGIN_LAYOUT_KIND.GRID:
						return {
							kind: item.kind,
							columns: Math.max(
								1,
								Math.min(PLUGIN_LAYOUT_MAX_GRID_COLUMNS, Math.floor(Number(item.columns) || 2)),
							),
							children: readNodes(Array.isArray(item.children) ? item.children : []),
						};
					case PLUGIN_LAYOUT_KIND.GROUPBOX:
						return {
							kind: item.kind,
							title: typeof item.title === 'string' ? item.title : '',
							children: readNodes(Array.isArray(item.children) ? item.children : []),
						};
					default:
						return {
							kind: item.kind,
							children: readNodes(Array.isArray(item.children) ? item.children : []),
						};
				}
			});
	return readNodes(json);
};
