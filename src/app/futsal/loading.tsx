import Image from "next/image";
export default function FutsalLoading() {
  return <main className="flex min-h-screen items-center justify-center bg-black"><div role="status" className="flex items-center gap-3 text-white"><Image src="/icon/futsal.svg" width={30} height={30} alt="" className="animate-spin motion-reduce:animate-none" /><span>풋살장을 불러오는 중입니다.</span></div></main>;
}
