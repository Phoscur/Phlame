import { mkdir, readFile, stat, writeFile } from 'fs/promises';
import { join } from 'path';
import type { Injector } from '@joist/di';
import { Zeit } from './app/signals/zeitgeber';
import { generateID as nanoid, NANOID_ALPHABET, NANOID_LENGTH } from './app/engine/ids';
import {
  NotFoundError,
  parseSave,
  SessionCorruptError,
  type PhlameSave,
  type SaveStore,
} from './save-store';

const SID_REGEX = new RegExp(`^[${NANOID_ALPHABET}]{${NANOID_LENGTH}}$`);

/** SIDs come from cookies — anything but a plain nanoid must be rejected before it reaches a file path */
export function isValidSID(sid: string): boolean {
  return SID_REGEX.test(sid);
}

/**
 * Basic Data Persistence (File)
 * Zeit is stored in ./data/zeit.json; sessions go through `FileSaveStore` below.
 * TODO? use an ORM or at least sqlite?
 */
export class Data {
  static FOLDER = './data';
  static zeroTime: Zeit = { timeMS: 0, tick: 0 };

  get zeitFile() {
    return join(Data.FOLDER, 'zeit.json');
  }

  constructor(public environment: string) {}

  async init(env: string) {
    this.environment = env;
    let newlySetup = false;
    if (!(await this.exists(Data.FOLDER))) {
      await mkdir(Data.FOLDER);
      newlySetup = true;
    }
    if (!(await this.exists(join(Data.FOLDER, 'session')))) {
      await mkdir(join(Data.FOLDER, 'session'));
      newlySetup = true;
    }
    return newlySetup;
  }

  async saveZeit(zeit: Zeit) {
    await this.save(this.zeitFile, zeit);
  }

  async save(fileName: string, data: object) {
    await writeFile(fileName, JSON.stringify(data, null, 2));
  }

  async loadZeit(): Promise<Zeit> {
    // TODO? would be great to have zod
    return this.load(this.zeitFile).catch(() => Data.zeroTime) as Promise<Zeit>;
  }

  /**
   * @throws NotFoundError|SessionCorruptError
   */
  async load(fileName: string): Promise<unknown> {
    if (!(await this.exists(fileName))) {
      throw new NotFoundError(`Not found: ${fileName}`);
    }
    try {
      const json = await readFile(fileName);
      return JSON.parse(json.toString());
    } catch (e: any) {
      throw new SessionCorruptError(`Session corrupt: ${fileName} - ${e}`);
    }
  }

  generateID() {
    return nanoid();
  }

  async exists(path: string) {
    return stat(path).catch(() => false);
  }
}

export type NanoID = string;

/**
 * The file backend of `SaveStore`: one `{ sid, save }` JSON file per session in
 * ./data/session/${environment}-${sid}.json, the environment read from `Data` at call time.
 */
export class FileSaveStore implements SaveStore {
  constructor(private readonly data: Data) {}

  fileOf(sid: NanoID) {
    return join(Data.FOLDER, 'session', `${this.data.environment}-${sid}.json`);
  }

  async load(sid: NanoID): Promise<PhlameSave> {
    if (!isValidSID(sid)) {
      throw new NotFoundError(`Invalid session ID`);
    }
    const file = this.fileOf(sid);
    return parseSave(saveOf(await this.data.load(file)), file);
  }

  async save(sid: NanoID, save: PhlameSave) {
    if (!isValidSID(sid)) {
      throw new NotFoundError(`Invalid session ID`);
    }
    await this.data.save(this.fileOf(sid), { sid, save });
  }

  async exists(sid: NanoID) {
    if (!isValidSID(sid)) {
      return false;
    }
    return Boolean(await this.data.exists(this.fileOf(sid)));
  }
}

function saveOf(file: unknown): unknown {
  return typeof file === 'object' && file !== null && 'save' in file ? file.save : undefined;
}

/** the server's `SAVE_STORE` provider: files, sharing the injector's `Data` and its environment */
export function fileSaveStore(injector: Injector): SaveStore {
  return new FileSaveStore(injector.inject(Data));
}
