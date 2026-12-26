import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import { BUILTIN_SAMPLES } from "./builtinSamples";
import { useSamples } from "./sampleStore";

/** Chooses one of the built-in samples or the user's own. */
export function SamplePicker({
  label,
  value,
  onPick,
}: {
  label: string;
  value: string;
  onPick: (id: string) => void;
}) {
  const { t } = useTranslation();
  const options = [
    ...BUILTIN_SAMPLES.map((s) => ({ id: s.id as string, name: t(s.nameKey) })),
    ...useSamples(),
  ];
  const index = Math.max(
    0,
    options.findIndex((o) => o.id === value),
  );
  const pick = (i: number) => onPick(options[(i + options.length) % options.length].id);
  return (
    <SettingRow
      label={label}
      value={options[index].name}
      options={options.map((o) => o.name)}
      selectedIndex={index}
      onSelectIndex={pick}
      onDec={() => pick(index - 1)}
      onInc={() => pick(index + 1)}
    />
  );
}
