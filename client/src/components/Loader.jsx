import { motion as Motion } from "framer-motion";

export default function Loader() {
  return (
    <div className="flex h-screen items-center justify-center bg-paper">
      <Motion.div
        className="h-12 w-12 rounded-md border-4 border-accent border-t-transparent"
        animate={{ rotate: 360 }}
        transition={{
          repeat: Infinity,
          duration: 1,
          ease: "linear",
        }}
      />
    </div>
  );
}
