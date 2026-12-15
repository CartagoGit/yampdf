let started = false;
const startController = () => {
	if (started) return;
	started = true;
	void import('../application/studio-controller.service.ts');
};
requestAnimationFrame(startController);
setTimeout(startController, 100);
