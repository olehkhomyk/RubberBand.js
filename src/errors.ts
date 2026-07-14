export class RubberBandError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class RubberBandInitializationError extends RubberBandError {}
export class RubberBandWasmLoadError extends RubberBandInitializationError {}
export class RubberBandValidationError extends RubberBandError {}
export class RubberBandProcessingError extends RubberBandError {}
export class RubberBandDisposedError extends RubberBandError {}
