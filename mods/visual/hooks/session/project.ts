// [SP_SESS_01_02] [SP_SESS_03_01] The reader of the files of `.session-view/` moved to the core (`hooks/projectfile.ts`,
// PL_VIS_DEC_05): the project theme reads with it too, with the session view part off. The part imports it from here.

export { PROJECT_DIR, type ProjectFile, readProjectFile, utf8Length } from '../projectfile'
