import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  GRADE_CALLOUT_CHARACTERS,
  GRADE_CALLOUT_GRADES,
  GRADE_CALLOUT_TAKES,
  GradeCalloutShuffle,
  gradeCalloutSrc,
} from './grade-callouts';

const APPROVED: Record<string, string> = {
  'cadence-A-1': '72fea435e3e5dd82a6c267967e6f9f07',
  'cadence-A-2': '6f7fc7cb2cb8eade55a28ff267b18511',
  'cadence-A-3': '4933ad8848891be86f5da3bf6ecbd5e4',
  'cadence-B-1': 'c7cabda4feb0eed5d671484011f7f580',
  'cadence-B-2': '01229d6f94ac88e34e52c06145decbc4',
  'cadence-B-3': '8bcb6faa2ec4ab07fc0258da45b272c6',
  'cadence-C-1': '74c66360c577396a269cc0a073f14c30',
  'cadence-C-2': '3957fcfcb86f44406942b6b8ab38a3c2',
  'cadence-C-3': '2164297c1019baf1661ae51539c2a13e',
  'cadence-D-1': '9f10b752f70f3608794ac966abd3a46b',
  'cadence-D-2': '02b5335c877a2b00f2b35a682a7f7683',
  'cadence-D-3': 'd72b4f6eef544c594d3141d94ec24bf3',
  'cadence-S-1': '0c65e4867a6d0fbddaab5d4f37e5bf8c',
  'cadence-S-2': '11bf5a436224dce07463e4ebaee52485',
  'cadence-S-3': 'c732cf93d5e846561a57b5cc5262e646',
  'cherry-A-1': '48acac6054ada6b78aec77a4310bbd37',
  'cherry-A-2': '1fd8515aa0db834d11b5e57f90e65dc4',
  'cherry-A-3': 'cdb01f36b1350e527ca1d6a33694899c',
  'cherry-B-1': 'cdd87467af6ed9386dce07bc39df9d0d',
  'cherry-B-2': 'ddf1942c690d7da59bf79be3497ba183',
  'cherry-B-3': 'cf5d6e29442125504b75f5b1c61dd497',
  'cherry-C-1': 'e415a04d8fe466b7324400693235c44d',
  'cherry-C-2': '63de5286a9e3fcde25acf45d097abe5a',
  'cherry-C-3': '2bae65129dd10fe003b798c350b3ca72',
  'cherry-D-1': '8ec38714f1259c9aef71d28a634dd1fa',
  'cherry-D-2': 'e5c495a5645521b89e6fa2f6b61115ef',
  'cherry-D-3': 'f373e23f5c7399a2ae27ba298afbfe86',
  'cherry-S-1': '45f647a69a689f9d1b03d6bc84e58e9a',
  'cherry-S-2': 'a34537b9d4168c143dda7e4ad0e70564',
  'cherry-S-3': '97375e80a3ca773d84f1fdafcdd631f7',
  'ginger-A-1': '5fcc44b0e91b13d0cf83ad705c93a804',
  'ginger-A-2': 'a979115c7ee4750d349ea98602cb4d3c',
  'ginger-A-3': '1dfca84d02b1a6ad24206b5d1f425204',
  'ginger-B-1': '93fda88e4ad7e5bf15e4c72cf93ce6fe',
  'ginger-B-2': 'cede25badcbce9745e9281f7ccefaadc',
  'ginger-B-3': '8ab0db404fa3ded0ca241b6abd80ad6e',
  'ginger-C-1': '06fc0fc10a1966c6ec2a26932d25355d',
  'ginger-C-2': 'fd8871896139c9657c857a5edcfa884f',
  'ginger-C-3': '35d227645d0633b24d45c9977be35d7d',
  'ginger-D-1': '53b4efb8552cb5f2d375979b6284cca8',
  'ginger-D-2': '406927076bac49c9c80b06d439bd84b6',
  'ginger-D-3': '12bbf1c8d62d9774b7f3121a72b1d8a2',
  'ginger-S-1': '8c9c864c1a12e0091c89bb982330cb64',
  'ginger-S-2': 'e2c27b21ab63106b0a899b85027b4039',
  'ginger-S-3': 'bd6404d8f093f17a238c2977953c06d7',
  'neon-A-1': 'adb0100c9ed270c2eb92115c692f4c6e',
  'neon-A-2': '6306b4254f439e7e0f925aeda7a75792',
  'neon-A-3': '81695cf9af96d282a73ffb6aaa93cc8c',
  'neon-B-1': 'a42caeef5218ff5aaa2729f83f8b3257',
  'neon-B-2': '2b930dbbdb8944992075d6c213864f10',
  'neon-B-3': '40d5b2c5f7f0a3bacdc80945cd17de7e',
  'neon-C-1': '720f518f8fb1f5d5e9c116a1a9d874bf',
  'neon-C-2': 'd7154cea20e2e36e01fdca664b45b3f6',
  'neon-C-3': '282b8093a9de4059584f3711ef5c8593',
  'neon-D-1': '7680fa42e068359b668c0311ce5345ef',
  'neon-D-2': 'dbcea94d4ba16b078500f88b69319f98',
  'neon-D-3': 'fcd44417fd59c51255e355596c1bf285',
  'neon-S-1': 'c252c482cf96fa5543de6cd51f7aaf57',
  'neon-S-2': '1f5bae3e81a8823679ce1065832c27df',
  'neon-S-3': '64bee845587359f37763d46ff3bbbff5',
  'sage-A-1': '5f226b0db8945170fe5d393c94987e82',
  'sage-A-2': 'fdc5d61b12e044518984dec33bdbdc27',
  'sage-A-3': 'c8b5e355a5e25c634913ecd638110000',
  'sage-B-1': '4321ac26697c512f7ef7e05dbb126bf9',
  'sage-B-2': 'f1f67a605ce93d5161b23286360823f6',
  'sage-B-3': 'ed52a210b1eafc68297859aa072debdc',
  'sage-C-1': 'c98fb0959475b1fd95c24dc411c9a704',
  'sage-C-2': '7d5dfa875fef479bb540c04f0282b68b',
  'sage-C-3': '87f7d58839c7d4504f82ff766325aed6',
  'sage-D-1': '7872fadcb96ed1471ed6625c553c0776',
  'sage-D-2': '7b05c006b12eb36e77e0f5a88bb4ddf3',
  'sage-D-3': '2b93a157731b26cea47cd08460079c45',
  'sage-S-1': '8c756bcfce56b0f8155b06e2228ced84',
  'sage-S-2': '287b1d438a17f533aed01c87cfad3d69',
  'sage-S-3': '88037dc52236e6cc0697a330796b7cef',
};

const md5 = (path: string) => createHash('md5').update(readFileSync(path).toString('base64'), 'base64').digest('hex');

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('post-song grade callouts', () => {
  it('ships exactly the 75 approved clips and caches each one', () => {
    const sw = readFileSync('public/sw.js').toString('utf8');
    let count = 0;
    for (const id of GRADE_CALLOUT_CHARACTERS)
      for (const grade of GRADE_CALLOUT_GRADES)
        for (const take of GRADE_CALLOUT_TAKES) {
          const src = gradeCalloutSrc([id, 'grade', grade, take].join('-'))!;
          expect(md5('public/' + src.slice(2))).toBe(APPROVED[[id, grade, take].join('-')]);
          expect(sw).toContain("'" + src + "'");
          count += 1;
        }
    expect(count).toBe(75);
    expect(sw.match(/audio\/grades\/drifa-/g)).toHaveLength(15);
    expect(sw.match(/audio\/versus\/drifa-/g)).toHaveLength(6);
  });

  it('uses the approved Ginger selection line and leaves the other names alone', () => {
    expect(md5('public/audio/names/char-ginger.mp3')).toBe('5a88ddb518dfdcf51b6124f3e05ff777');
    expect(md5('public/audio/names/char-neon.mp3')).toBe('21d89cbc5402af657846768d6f3081bf');
    expect(md5('public/audio/names/char-cherry.mp3')).toBe('1f956c071a2f5ed4ee9815367dd27db8');
    expect(md5('public/audio/names/char-sage.mp3')).toBe('c7f911f6787af7db706dbb6f9988096f');
    expect(md5('public/audio/names/char-cadence.mp3')).toBe('e65acb9fe5fb52df3cf19e486924d2da');
  });

  it('plays all three takes before repeating and never opens a round with the last take', () => {
    const shuffle = new GradeCalloutShuffle(memoryStore());
    const played = Array.from({ length: 300 }, () => shuffle.next('neon', 'S')!);
    for (let i = 0; i < played.length; i += 3) expect(new Set(played.slice(i, i + 3)).size).toBe(3);
    for (let i = 1; i < played.length; i += 1) expect(played[i]).not.toBe(played[i - 1]);
  });

  it('keeps a separate rotation per dancer and grade across reloads', () => {
    const store = memoryStore();
    const first = new GradeCalloutShuffle(store).next('sage', 'B');
    new GradeCalloutShuffle(store).next('sage', 'C');
    const later = new GradeCalloutShuffle(store);
    const rest = [later.next('sage', 'B'), later.next('sage', 'B')];
    expect(new Set([first, ...rest]).size).toBe(3);
  });

  it('ignores a broken saved state', () => {
    const store = memoryStore();
    store.setItem('fourbeat-grade-callouts-v1', 'not json');
    expect(new GradeCalloutShuffle(store).next('cherry', 'D')).toMatch(/^cherry-grade-D-[123]$/);
  });
});
