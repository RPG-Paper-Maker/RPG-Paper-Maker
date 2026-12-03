/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { readJSON, writeJSON } from '../../common/Platform';
import { Project } from '../../core/Project';

const FILE_KEYBOARD = 'keyboard.json';
const FILE_LANGS = 'langs.json';
const LOCALE_SHORTS = ['en', 'fr', 'de', 'br', 'es', 'it', 'pl', 'ru', 'uk', 'jp', 'cn', 'ko'];

const SCROLL_UP_BY_LOCALE: Record<string, string> = {
	en: 'Scroll menu up',
	fr: 'Défiler le menu vers le haut',
	de: 'Menü nach oben scrollen',
	br: 'Rolar o menu para cima',
	es: 'Desplazar el menú hacia arriba',
	it: "Scorri il menu verso l'alto",
	pl: 'Przewiń menu w górę',
	ru: 'Прокрутить меню вверх',
	uk: 'Прокрутити меню вгору',
	jp: 'メニューを上にスクロール',
	cn: '向上滚动菜单',
	ko: '메뉴 위로 스크롤',
};

const SCROLL_DOWN_BY_LOCALE: Record<string, string> = {
	en: 'Scroll menu down',
	fr: 'Défiler le menu vers le bas',
	de: 'Menü nach unten scrollen',
	br: 'Rolar o menu para baixo',
	es: 'Desplazar el menú hacia abajo',
	it: 'Scorri il menu verso il basso',
	pl: 'Przewiń menu w dół',
	ru: 'Прокрутить меню вниз',
	uk: 'Прокрутити меню вниз',
	jp: 'メニューを下にスクロール',
	cn: '向下滚动菜单',
	ko: '메뉴 아래로 스크롤',
};

type LanguageJSON = { id: number; kind?: number };
type KeyboardJSON = { id: number; abr: string; names: Record<string, string>; sc: string[][] };

class ProjectUpdater_3_2_35 {
	static join(...parts: string[]): string {
		return parts.join('/').replaceAll('\\', '/');
	}

	static getNames(langs: LanguageJSON[], byLocale: Record<string, string>): Record<string, string> {
		const names: Record<string, string> = {};
		for (const lang of langs) {
			const short = lang.kind && lang.kind > 0 ? LOCALE_SHORTS[lang.kind - 1] : null;
			names[String(lang.id)] = (short && byLocale[short]) || byLocale['en'];
		}
		return names;
	}

	static async update() {
		const projectPath = Project.current!.getPath();
		const keyboardPath = this.join(projectPath, FILE_KEYBOARD);
		const json = await readJSON(keyboardPath);
		if (!json || (json.su !== undefined && json.sd !== undefined)) {
			return;
		}
		const jsonLangs = await readJSON(this.join(projectPath, FILE_LANGS));
		const langs = (jsonLangs?.langs as LanguageJSON[] | undefined) ?? [];
		if (langs.length === 0) {
			langs.push({ id: 1, kind: 1 });
		}
		const list = (json.list as KeyboardJSON[]) ?? [];
		const addKey = (abbreviation: string, shortcut: string, byLocale: Record<string, string>) => {
			const id = Math.max(0, ...list.map((key) => key.id)) + 1;
			list.push({ id, abr: abbreviation, names: this.getNames(langs, byLocale), sc: [[shortcut]] });
			return id;
		};
		if (json.su === undefined) {
			json.su = addKey('ScrollUpMenu', 'PageUp', SCROLL_UP_BY_LOCALE);
		}
		if (json.sd === undefined) {
			json.sd = addKey('ScrollDownMenu', 'PageDown', SCROLL_DOWN_BY_LOCALE);
		}
		json.list = list;
		await writeJSON(keyboardPath, json);
	}
}

export { ProjectUpdater_3_2_35 };
