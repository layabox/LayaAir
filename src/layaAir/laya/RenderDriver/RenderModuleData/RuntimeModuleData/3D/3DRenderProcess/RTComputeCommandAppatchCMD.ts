import { ComputeCommandAppatchCMD, RenderCMDType } from "../../../../DriverDesign/RenderDevice/IRenderCMD";
import type { IComputeContext } from "../../../../DriverDesign/RenderDevice/ComputeShader/IComputeContext";

/** @internal Native render lists use the recorded compute context itself as their command. */
export class RTComputeCommandAppatchCMD extends ComputeCommandAppatchCMD {
    type = RenderCMDType.ComputeCommandAppatch;
    declare computeContext: IComputeContext & { readonly _nativeObj: unknown };

    get _nativeObj() {
        return this.computeContext?._nativeObj;
    }

    apply(): void {
        this.computeContext.executeCMDs();
    }
}
