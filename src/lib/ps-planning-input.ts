import { z } from "zod";

/** Server inputs are numeric JSON values, never coerced or repaired strings. */
export const psNominalHmSchema=z.number({error:"HM nominal PS harus berupa angka."})
  .int("HM nominal PS harus bilangan bulat.").min(0,"HM nominal PS tidak boleh negatif.")
  .max(999999750,"HM nominal PS melebihi batas.");
export const psActualHmSchema=z.number({error:"HM aktual harus berupa angka."})
  .int("HM aktual harus bilangan bulat.").min(0,"HM aktual tidak boleh negatif.")
  .max(999999999,"HM aktual melebihi batas.");
