import { LookClock, type LookFrame, type PlayLook } from './index';
import { discSkip, notResponding } from './miss';
import { World, type WorldId } from './worlds';

/** Disc and PC player keep the game's own lanes, notes and sparks. Only what is around them is theirs. */
abstract class SceneLook implements PlayLook {
  abstract readonly id: WorldId;
  readonly board = false;
  readonly ownSparks = false;
  private readonly clock = new LookClock();
  private world: World | null = null;

  backdrop(f: LookFrame, playing: number): void {
    (this.world ??= new World(this.id)).stage(f.ctx, f.w, f.h, this.clock.read(f), f.tones);
    f.ctx.globalAlpha = 0.12 * playing;
    f.ctx.fillStyle = '#05060d';
    f.ctx.fillRect(0, 0, f.w, f.h);
    f.ctx.globalAlpha = 1;
  }

  abstract damage(f: LookFrame): void;
  lane(): void {}
  note(): void {}
  outline(): void {}
  target(): void {}
  hit(): void {}
  front(): void {}
  sideBack(): void {}
  sideFront(): void {}
  clear(): void {}
}

export class DiscLook extends SceneLook {
  readonly id = 'disc';
  damage(f: LookFrame): void {
    discSkip(f);
  }
}

export class PlayerLook extends SceneLook {
  readonly id = 'player';
  damage(f: LookFrame): void {
    notResponding(f);
  }
}
