export default function DrawerField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex w-full lg:w-[80%] items-center justify-between gap-8 lg:gap-10">
      <span className="text-sm lg:text-base flex-1 text-[#777b86]">{label}</span>
      <span className="text-sm lg:text-base text-start flex-1 text-[#17191c] bold">{value}</span>
    </div>
  );
}