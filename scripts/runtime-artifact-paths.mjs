import {
    constants,
    closeSync,
    existsSync,
    fstatSync,
    lstatSync,
    mkdirSync,
    openSync,
    readFileSync,
    realpathSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directories = { artifacts: 'runtime-artifacts', consumer: 'runtime-consumer' };

export function isRuntimeEntry(url) {
    return process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(url);
}

/** Runtime cohorts use only fixed children of the workflow-owned temporary directory. */
export function runtimeDirectory(temporary, kind, create = false) {
    if (!temporary) throw new Error('RUNNER_TEMP is required for runtime cohort files.');
    const destination = join(realpathSync(temporary), directories[kind]);
    if (create && !existsSync(destination)) mkdirSync(destination, { mode: 0o700 });
    if (!lstatSync(destination).isDirectory() || realpathSync(destination) !== destination) {
        throw new Error('Runtime cohort directories must be real directories without symlinks.');
    }
    return destination;
}

export function regularArtifact(file) {
    if (!lstatSync(file).isFile() || realpathSync(file) !== file) {
        throw new Error('Runtime artifact inputs must be regular files without symlinks.');
    }
    return file;
}

export function readArtifact(file) {
    const descriptor = openSync(
        regularArtifact(file),
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
        if (!fstatSync(descriptor).isFile())
            throw new Error('Runtime artifact is not a regular file.');
        return readFileSync(descriptor);
    } finally {
        closeSync(descriptor);
    }
}

/** Existing outputs, including symlinks, cannot be replaced by cohort preparation. */
export function writeNewArtifact(file, data) {
    const descriptor = openSync(
        file,
        constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,
        0o600,
    );
    try {
        writeFileSync(descriptor, data);
    } finally {
        closeSync(descriptor);
    }
}
