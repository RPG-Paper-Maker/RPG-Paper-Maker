/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { EVENT_COMMAND_KIND, JSONType } from '../../common';
import { MapObjectCommandType } from '../../models';
import { ProjectUpdater } from '../ProjectUpdater';

class ProjectUpdater_3_2_39 {
	static updateSendEvent(command: JSONType) {
		if (command.kind !== EVENT_COMMAND_KIND.SEND_EVENT) {
			return;
		}
		const list = command.command as MapObjectCommandType[];
		if (list[0] === 1) {
			list.splice(5, 0, 0);
		}
	}

	static async update() {
		await ProjectUpdater.updateAllCommands((command) => this.updateSendEvent(command));
	}
}

export { ProjectUpdater_3_2_39 };
