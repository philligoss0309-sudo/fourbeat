import { LookClock, type LookFrame, type PlayLook } from './index';
import { discSkip, notResponding } from './miss';
import { World, type Tones, type WorldId } from './worlds';

/** Disc and PC player keep the game's own lanes, notes and sparks. Only what is around them is theirs. */
abstract class SceneLook implements PlayLook {
  abstract readonly id: WorldId;
  readonly board = false;
  readonly ownSparks = false;
  private readonly clock = new LookClock();
  private made: World | null = null;

  private get world(): World {
    return (this.made ??= new World(this.id));
  }

  backdrop(f: LookFrame): void {
    this.world.stage(f.ctx, f.w, f.h, this.clock.read(f), f.tones);
  }

  floor(g: CanvasRenderingContext2D, w: number, h: number, tones: Tones): boolean {
    return this.world.floor(g, w, h, tones);
  }

  shade(g: CanvasRenderingContext2D, w: number, h: number, step: number, playing: number): void {
    this.world.shade(g, w, h, step);
    g.globalAlpha = 0.12 * playing;
    g.fillStyle = '#05060d';
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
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
