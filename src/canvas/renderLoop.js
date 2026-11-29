// The terrestrial renderer has one scheduled frame. A scene with its own renderer can release it.
export const renderLoopMethods = {
  startLoop() {
    if (this.animFrameId != null || typeof requestAnimationFrame !== 'function') return;
    this.lastTime = performance.now();
    const draw = now => {
      const currentFrame = this.animFrameId;
      try {
        this.render(now);
      } catch (error) {
        if (this.animFrameId === currentFrame) this.animFrameId = null;
        throw error;
      }
      // The current scene may have stopped or restarted the loop while drawing.
      if (this.animFrameId === currentFrame) this.animFrameId = requestAnimationFrame(draw);
    };
    this.animFrameId = requestAnimationFrame(draw);
  },

  stopLoop() {
    if (this.animFrameId == null) return;
    cancelAnimationFrame(this.animFrameId);
    this.animFrameId = null;
  },
};
