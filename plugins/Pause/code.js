const pluginName = "Pause";

class WaitUnpaused extends EventCommand.Base
{
	constructor(time)
	{
		super();
		this.currentTime = 0;
		this.finishTime = time;
	}

	update(currentState)
	{
		if (!Scene.Map.current || !Scene.Map.current.multipleTextBoxesPlugin_pause)
			this.currentTime += Manager.Stack.elapsedTime;
		return this.currentTime >= this.finishTime;
	}
}

const oldReactionUpdateFunc = Core.ReactionInterpreter.prototype.update;
Core.ReactionInterpreter.prototype.update = function()
{
	if (!Scene.Map.current.multipleTextBoxesPlugin_pause || (!!this.currentMapObject && this.currentMapObject.isHero))
		oldReactionUpdateFunc.call(this);
};

const oldMapUpdateFunc = Scene.Map.prototype.update;
Scene.Map.prototype.update = function()
{
	if (!this.multipleTextBoxesPlugin_pause)
		oldMapUpdateFunc.call(this);
	else
	{
		this.mapProperties.startupObject.update();
		Scene.Base.prototype.update.call(this);
	}
};

Manager.Plugins.registerCommand(pluginName, "Pause", () =>
{
	Scene.Map.current.multipleTextBoxesPlugin_pause = true;
});

Manager.Plugins.registerCommand(pluginName, "Unpause", () =>
{
	Scene.Map.current.multipleTextBoxesPlugin_pause = false;
});

Manager.Plugins.registerCommand(pluginName, "Wait", (time) =>
{
	const c = Core.ReactionInterpreter.currentReaction.currentCommand;
	if (!c.hasCustomWaitCommand)
	{
		c.hasCustomWaitCommand = true;
		const n = c.next;
		c.next = new Core.Node(c.parent, new WaitUnpaused(time * 1000));
		c.next.next = n;
	}
	else
	{
		c.next.data.currentTime = 0;
		c.next.data.finishTime = time * 1000;
	}
});
