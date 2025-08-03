// node_modules/signature_pad/dist/signature_pad.js
var Point = class {
  constructor(x, y, pressure, time) {
    if (isNaN(x) || isNaN(y)) {
      throw new Error(`Point is invalid: (${x}, ${y})`);
    }
    this.x = +x;
    this.y = +y;
    this.pressure = pressure || 0;
    this.time = time || Date.now();
  }
  distanceTo(start) {
    return Math.sqrt(Math.pow(this.x - start.x, 2) + Math.pow(this.y - start.y, 2));
  }
  equals(other) {
    return this.x === other.x && this.y === other.y && this.pressure === other.pressure && this.time === other.time;
  }
  velocityFrom(start) {
    return this.time !== start.time ? this.distanceTo(start) / (this.time - start.time) : 0;
  }
};
var Bezier = class _Bezier {
  static fromPoints(points, widths) {
    const c2 = this.calculateControlPoints(points[0], points[1], points[2]).c2;
    const c3 = this.calculateControlPoints(points[1], points[2], points[3]).c1;
    return new _Bezier(points[1], c2, c3, points[2], widths.start, widths.end);
  }
  static calculateControlPoints(s1, s2, s3) {
    const dx1 = s1.x - s2.x;
    const dy1 = s1.y - s2.y;
    const dx2 = s2.x - s3.x;
    const dy2 = s2.y - s3.y;
    const m1 = { x: (s1.x + s2.x) / 2, y: (s1.y + s2.y) / 2 };
    const m2 = { x: (s2.x + s3.x) / 2, y: (s2.y + s3.y) / 2 };
    const l1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);
    const l2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);
    const dxm = m1.x - m2.x;
    const dym = m1.y - m2.y;
    const k = l1 + l2 == 0 ? 0 : l2 / (l1 + l2);
    const cm = { x: m2.x + dxm * k, y: m2.y + dym * k };
    const tx = s2.x - cm.x;
    const ty = s2.y - cm.y;
    return {
      c1: new Point(m1.x + tx, m1.y + ty),
      c2: new Point(m2.x + tx, m2.y + ty)
    };
  }
  constructor(startPoint, control2, control1, endPoint, startWidth, endWidth) {
    this.startPoint = startPoint;
    this.control2 = control2;
    this.control1 = control1;
    this.endPoint = endPoint;
    this.startWidth = startWidth;
    this.endWidth = endWidth;
  }
  length() {
    const steps = 10;
    let length = 0;
    let px;
    let py;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const cx = this.point(t, this.startPoint.x, this.control1.x, this.control2.x, this.endPoint.x);
      const cy = this.point(t, this.startPoint.y, this.control1.y, this.control2.y, this.endPoint.y);
      if (i > 0) {
        const xdiff = cx - px;
        const ydiff = cy - py;
        length += Math.sqrt(xdiff * xdiff + ydiff * ydiff);
      }
      px = cx;
      py = cy;
    }
    return length;
  }
  point(t, start, c1, c2, end) {
    return start * (1 - t) * (1 - t) * (1 - t) + 3 * c1 * (1 - t) * (1 - t) * t + 3 * c2 * (1 - t) * t * t + end * t * t * t;
  }
};
var SignatureEventTarget = class {
  constructor() {
    try {
      this._et = new EventTarget();
    } catch (_a) {
      this._et = document;
    }
  }
  addEventListener(type, listener, options) {
    this._et.addEventListener(type, listener, options);
  }
  dispatchEvent(event) {
    return this._et.dispatchEvent(event);
  }
  removeEventListener(type, callback, options) {
    this._et.removeEventListener(type, callback, options);
  }
};
function throttle(fn, wait = 250) {
  let previous = 0;
  let timeout = null;
  let result;
  let storedContext;
  let storedArgs;
  const later = () => {
    previous = Date.now();
    timeout = null;
    result = fn.apply(storedContext, storedArgs);
    if (!timeout) {
      storedContext = null;
      storedArgs = [];
    }
  };
  return function wrapper(...args) {
    const now = Date.now();
    const remaining = wait - (now - previous);
    storedContext = this;
    storedArgs = args;
    if (remaining <= 0 || remaining > wait) {
      if (timeout) {
        clearTimeout(timeout);
        timeout = null;
      }
      previous = now;
      result = fn.apply(storedContext, storedArgs);
      if (!timeout) {
        storedContext = null;
        storedArgs = [];
      }
    } else if (!timeout) {
      timeout = window.setTimeout(later, remaining);
    }
    return result;
  };
}
var SignaturePad = class _SignaturePad extends SignatureEventTarget {
  constructor(canvas, options = {}) {
    var _a, _b, _c;
    super();
    this.canvas = canvas;
    this._drawingStroke = false;
    this._isEmpty = true;
    this._lastPoints = [];
    this._data = [];
    this._lastVelocity = 0;
    this._lastWidth = 0;
    this._handleMouseDown = (event) => {
      if (!this._isLeftButtonPressed(event, true) || this._drawingStroke) {
        return;
      }
      this._strokeBegin(this._pointerEventToSignatureEvent(event));
    };
    this._handleMouseMove = (event) => {
      if (!this._isLeftButtonPressed(event, true) || !this._drawingStroke) {
        this._strokeEnd(this._pointerEventToSignatureEvent(event), false);
        return;
      }
      this._strokeMoveUpdate(this._pointerEventToSignatureEvent(event));
    };
    this._handleMouseUp = (event) => {
      if (this._isLeftButtonPressed(event)) {
        return;
      }
      this._strokeEnd(this._pointerEventToSignatureEvent(event));
    };
    this._handleTouchStart = (event) => {
      if (event.targetTouches.length !== 1 || this._drawingStroke) {
        return;
      }
      if (event.cancelable) {
        event.preventDefault();
      }
      this._strokeBegin(this._touchEventToSignatureEvent(event));
    };
    this._handleTouchMove = (event) => {
      if (event.targetTouches.length !== 1) {
        return;
      }
      if (event.cancelable) {
        event.preventDefault();
      }
      if (!this._drawingStroke) {
        this._strokeEnd(this._touchEventToSignatureEvent(event), false);
        return;
      }
      this._strokeMoveUpdate(this._touchEventToSignatureEvent(event));
    };
    this._handleTouchEnd = (event) => {
      if (event.targetTouches.length !== 0) {
        return;
      }
      if (event.cancelable) {
        event.preventDefault();
      }
      this.canvas.removeEventListener("touchmove", this._handleTouchMove);
      this._strokeEnd(this._touchEventToSignatureEvent(event));
    };
    this._handlePointerDown = (event) => {
      if (!event.isPrimary || !this._isLeftButtonPressed(event) || this._drawingStroke) {
        return;
      }
      event.preventDefault();
      this._strokeBegin(this._pointerEventToSignatureEvent(event));
    };
    this._handlePointerMove = (event) => {
      if (!event.isPrimary) {
        return;
      }
      if (!this._isLeftButtonPressed(event, true) || !this._drawingStroke) {
        this._strokeEnd(this._pointerEventToSignatureEvent(event), false);
        return;
      }
      event.preventDefault();
      this._strokeMoveUpdate(this._pointerEventToSignatureEvent(event));
    };
    this._handlePointerUp = (event) => {
      if (!event.isPrimary || this._isLeftButtonPressed(event)) {
        return;
      }
      event.preventDefault();
      this._strokeEnd(this._pointerEventToSignatureEvent(event));
    };
    this.velocityFilterWeight = options.velocityFilterWeight || 0.7;
    this.minWidth = options.minWidth || 0.5;
    this.maxWidth = options.maxWidth || 2.5;
    this.throttle = (_a = options.throttle) !== null && _a !== void 0 ? _a : 16;
    this.minDistance = (_b = options.minDistance) !== null && _b !== void 0 ? _b : 5;
    this.dotSize = options.dotSize || 0;
    this.penColor = options.penColor || "black";
    this.backgroundColor = options.backgroundColor || "rgba(0,0,0,0)";
    this.compositeOperation = options.compositeOperation || "source-over";
    this.canvasContextOptions = (_c = options.canvasContextOptions) !== null && _c !== void 0 ? _c : {};
    this._strokeMoveUpdate = this.throttle ? throttle(_SignaturePad.prototype._strokeUpdate, this.throttle) : _SignaturePad.prototype._strokeUpdate;
    this._ctx = canvas.getContext("2d", this.canvasContextOptions);
    this.clear();
    this.on();
  }
  clear() {
    const { _ctx: ctx, canvas } = this;
    ctx.fillStyle = this.backgroundColor;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    this._data = [];
    this._reset(this._getPointGroupOptions());
    this._isEmpty = true;
  }
  fromDataURL(dataUrl, options = {}) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const ratio = options.ratio || window.devicePixelRatio || 1;
      const width = options.width || this.canvas.width / ratio;
      const height = options.height || this.canvas.height / ratio;
      const xOffset = options.xOffset || 0;
      const yOffset = options.yOffset || 0;
      this._reset(this._getPointGroupOptions());
      image.onload = () => {
        this._ctx.drawImage(image, xOffset, yOffset, width, height);
        resolve();
      };
      image.onerror = (error) => {
        reject(error);
      };
      image.crossOrigin = "anonymous";
      image.src = dataUrl;
      this._isEmpty = false;
    });
  }
  toDataURL(type = "image/png", encoderOptions) {
    switch (type) {
      case "image/svg+xml":
        if (typeof encoderOptions !== "object") {
          encoderOptions = void 0;
        }
        return `data:image/svg+xml;base64,${btoa(this.toSVG(encoderOptions))}`;
      default:
        if (typeof encoderOptions !== "number") {
          encoderOptions = void 0;
        }
        return this.canvas.toDataURL(type, encoderOptions);
    }
  }
  on() {
    this.canvas.style.touchAction = "none";
    this.canvas.style.msTouchAction = "none";
    this.canvas.style.userSelect = "none";
    const isIOS = /Macintosh/.test(navigator.userAgent) && "ontouchstart" in document;
    if (window.PointerEvent && !isIOS) {
      this._handlePointerEvents();
    } else {
      this._handleMouseEvents();
      if ("ontouchstart" in window) {
        this._handleTouchEvents();
      }
    }
  }
  off() {
    this.canvas.style.touchAction = "auto";
    this.canvas.style.msTouchAction = "auto";
    this.canvas.style.userSelect = "auto";
    this.canvas.removeEventListener("pointerdown", this._handlePointerDown);
    this.canvas.removeEventListener("mousedown", this._handleMouseDown);
    this.canvas.removeEventListener("touchstart", this._handleTouchStart);
    this._removeMoveUpEventListeners();
  }
  _getListenerFunctions() {
    var _a;
    const canvasWindow = window.document === this.canvas.ownerDocument ? window : (_a = this.canvas.ownerDocument.defaultView) !== null && _a !== void 0 ? _a : this.canvas.ownerDocument;
    return {
      addEventListener: canvasWindow.addEventListener.bind(canvasWindow),
      removeEventListener: canvasWindow.removeEventListener.bind(canvasWindow)
    };
  }
  _removeMoveUpEventListeners() {
    const { removeEventListener } = this._getListenerFunctions();
    removeEventListener("pointermove", this._handlePointerMove);
    removeEventListener("pointerup", this._handlePointerUp);
    removeEventListener("mousemove", this._handleMouseMove);
    removeEventListener("mouseup", this._handleMouseUp);
    removeEventListener("touchmove", this._handleTouchMove);
    removeEventListener("touchend", this._handleTouchEnd);
  }
  isEmpty() {
    return this._isEmpty;
  }
  fromData(pointGroups, { clear = true } = {}) {
    if (clear) {
      this.clear();
    }
    this._fromData(pointGroups, this._drawCurve.bind(this), this._drawDot.bind(this));
    this._data = this._data.concat(pointGroups);
  }
  toData() {
    return this._data;
  }
  _isLeftButtonPressed(event, only) {
    if (only) {
      return event.buttons === 1;
    }
    return (event.buttons & 1) === 1;
  }
  _pointerEventToSignatureEvent(event) {
    return {
      event,
      type: event.type,
      x: event.clientX,
      y: event.clientY,
      pressure: "pressure" in event ? event.pressure : 0
    };
  }
  _touchEventToSignatureEvent(event) {
    const touch = event.changedTouches[0];
    return {
      event,
      type: event.type,
      x: touch.clientX,
      y: touch.clientY,
      pressure: touch.force
    };
  }
  _getPointGroupOptions(group) {
    return {
      penColor: group && "penColor" in group ? group.penColor : this.penColor,
      dotSize: group && "dotSize" in group ? group.dotSize : this.dotSize,
      minWidth: group && "minWidth" in group ? group.minWidth : this.minWidth,
      maxWidth: group && "maxWidth" in group ? group.maxWidth : this.maxWidth,
      velocityFilterWeight: group && "velocityFilterWeight" in group ? group.velocityFilterWeight : this.velocityFilterWeight,
      compositeOperation: group && "compositeOperation" in group ? group.compositeOperation : this.compositeOperation
    };
  }
  _strokeBegin(event) {
    const cancelled = !this.dispatchEvent(new CustomEvent("beginStroke", { detail: event, cancelable: true }));
    if (cancelled) {
      return;
    }
    const { addEventListener } = this._getListenerFunctions();
    switch (event.event.type) {
      case "mousedown":
        addEventListener("mousemove", this._handleMouseMove);
        addEventListener("mouseup", this._handleMouseUp);
        break;
      case "touchstart":
        addEventListener("touchmove", this._handleTouchMove);
        addEventListener("touchend", this._handleTouchEnd);
        break;
      case "pointerdown":
        addEventListener("pointermove", this._handlePointerMove);
        addEventListener("pointerup", this._handlePointerUp);
        break;
    }
    this._drawingStroke = true;
    const pointGroupOptions = this._getPointGroupOptions();
    const newPointGroup = Object.assign(Object.assign({}, pointGroupOptions), { points: [] });
    this._data.push(newPointGroup);
    this._reset(pointGroupOptions);
    this._strokeUpdate(event);
  }
  _strokeUpdate(event) {
    if (!this._drawingStroke) {
      return;
    }
    if (this._data.length === 0) {
      this._strokeBegin(event);
      return;
    }
    this.dispatchEvent(new CustomEvent("beforeUpdateStroke", { detail: event }));
    const point = this._createPoint(event.x, event.y, event.pressure);
    const lastPointGroup = this._data[this._data.length - 1];
    const lastPoints = lastPointGroup.points;
    const lastPoint = lastPoints.length > 0 && lastPoints[lastPoints.length - 1];
    const isLastPointTooClose = lastPoint ? point.distanceTo(lastPoint) <= this.minDistance : false;
    const pointGroupOptions = this._getPointGroupOptions(lastPointGroup);
    if (!lastPoint || !(lastPoint && isLastPointTooClose)) {
      const curve = this._addPoint(point, pointGroupOptions);
      if (!lastPoint) {
        this._drawDot(point, pointGroupOptions);
      } else if (curve) {
        this._drawCurve(curve, pointGroupOptions);
      }
      lastPoints.push({
        time: point.time,
        x: point.x,
        y: point.y,
        pressure: point.pressure
      });
    }
    this.dispatchEvent(new CustomEvent("afterUpdateStroke", { detail: event }));
  }
  _strokeEnd(event, shouldUpdate = true) {
    this._removeMoveUpEventListeners();
    if (!this._drawingStroke) {
      return;
    }
    if (shouldUpdate) {
      this._strokeUpdate(event);
    }
    this._drawingStroke = false;
    this.dispatchEvent(new CustomEvent("endStroke", { detail: event }));
  }
  _handlePointerEvents() {
    this._drawingStroke = false;
    this.canvas.addEventListener("pointerdown", this._handlePointerDown);
  }
  _handleMouseEvents() {
    this._drawingStroke = false;
    this.canvas.addEventListener("mousedown", this._handleMouseDown);
  }
  _handleTouchEvents() {
    this.canvas.addEventListener("touchstart", this._handleTouchStart);
  }
  _reset(options) {
    this._lastPoints = [];
    this._lastVelocity = 0;
    this._lastWidth = (options.minWidth + options.maxWidth) / 2;
    this._ctx.fillStyle = options.penColor;
    this._ctx.globalCompositeOperation = options.compositeOperation;
  }
  _createPoint(x, y, pressure) {
    const rect = this.canvas.getBoundingClientRect();
    return new Point(x - rect.left, y - rect.top, pressure, (/* @__PURE__ */ new Date()).getTime());
  }
  _addPoint(point, options) {
    const { _lastPoints } = this;
    _lastPoints.push(point);
    if (_lastPoints.length > 2) {
      if (_lastPoints.length === 3) {
        _lastPoints.unshift(_lastPoints[0]);
      }
      const widths = this._calculateCurveWidths(_lastPoints[1], _lastPoints[2], options);
      const curve = Bezier.fromPoints(_lastPoints, widths);
      _lastPoints.shift();
      return curve;
    }
    return null;
  }
  _calculateCurveWidths(startPoint, endPoint, options) {
    const velocity = options.velocityFilterWeight * endPoint.velocityFrom(startPoint) + (1 - options.velocityFilterWeight) * this._lastVelocity;
    const newWidth = this._strokeWidth(velocity, options);
    const widths = {
      end: newWidth,
      start: this._lastWidth
    };
    this._lastVelocity = velocity;
    this._lastWidth = newWidth;
    return widths;
  }
  _strokeWidth(velocity, options) {
    return Math.max(options.maxWidth / (velocity + 1), options.minWidth);
  }
  _drawCurveSegment(x, y, width) {
    const ctx = this._ctx;
    ctx.moveTo(x, y);
    ctx.arc(x, y, width, 0, 2 * Math.PI, false);
    this._isEmpty = false;
  }
  _drawCurve(curve, options) {
    const ctx = this._ctx;
    const widthDelta = curve.endWidth - curve.startWidth;
    const drawSteps = Math.ceil(curve.length()) * 2;
    ctx.beginPath();
    ctx.fillStyle = options.penColor;
    for (let i = 0; i < drawSteps; i += 1) {
      const t = i / drawSteps;
      const tt = t * t;
      const ttt = tt * t;
      const u = 1 - t;
      const uu = u * u;
      const uuu = uu * u;
      let x = uuu * curve.startPoint.x;
      x += 3 * uu * t * curve.control1.x;
      x += 3 * u * tt * curve.control2.x;
      x += ttt * curve.endPoint.x;
      let y = uuu * curve.startPoint.y;
      y += 3 * uu * t * curve.control1.y;
      y += 3 * u * tt * curve.control2.y;
      y += ttt * curve.endPoint.y;
      const width = Math.min(curve.startWidth + ttt * widthDelta, options.maxWidth);
      this._drawCurveSegment(x, y, width);
    }
    ctx.closePath();
    ctx.fill();
  }
  _drawDot(point, options) {
    const ctx = this._ctx;
    const width = options.dotSize > 0 ? options.dotSize : (options.minWidth + options.maxWidth) / 2;
    ctx.beginPath();
    this._drawCurveSegment(point.x, point.y, width);
    ctx.closePath();
    ctx.fillStyle = options.penColor;
    ctx.fill();
  }
  _fromData(pointGroups, drawCurve, drawDot) {
    for (const group of pointGroups) {
      const { points } = group;
      const pointGroupOptions = this._getPointGroupOptions(group);
      if (points.length > 1) {
        for (let j = 0; j < points.length; j += 1) {
          const basicPoint = points[j];
          const point = new Point(basicPoint.x, basicPoint.y, basicPoint.pressure, basicPoint.time);
          if (j === 0) {
            this._reset(pointGroupOptions);
          }
          const curve = this._addPoint(point, pointGroupOptions);
          if (curve) {
            drawCurve(curve, pointGroupOptions);
          }
        }
      } else {
        this._reset(pointGroupOptions);
        drawDot(points[0], pointGroupOptions);
      }
    }
  }
  toSVG({ includeBackgroundColor = false } = {}) {
    const pointGroups = this._data;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const minX = 0;
    const minY = 0;
    const maxX = this.canvas.width / ratio;
    const maxY = this.canvas.height / ratio;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    svg.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    svg.setAttribute("viewBox", `${minX} ${minY} ${maxX} ${maxY}`);
    svg.setAttribute("width", maxX.toString());
    svg.setAttribute("height", maxY.toString());
    if (includeBackgroundColor && this.backgroundColor) {
      const rect = document.createElement("rect");
      rect.setAttribute("width", "100%");
      rect.setAttribute("height", "100%");
      rect.setAttribute("fill", this.backgroundColor);
      svg.appendChild(rect);
    }
    this._fromData(pointGroups, (curve, { penColor }) => {
      const path = document.createElement("path");
      if (!isNaN(curve.control1.x) && !isNaN(curve.control1.y) && !isNaN(curve.control2.x) && !isNaN(curve.control2.y)) {
        const attr = `M ${curve.startPoint.x.toFixed(3)},${curve.startPoint.y.toFixed(3)} C ${curve.control1.x.toFixed(3)},${curve.control1.y.toFixed(3)} ${curve.control2.x.toFixed(3)},${curve.control2.y.toFixed(3)} ${curve.endPoint.x.toFixed(3)},${curve.endPoint.y.toFixed(3)}`;
        path.setAttribute("d", attr);
        path.setAttribute("stroke-width", (curve.endWidth * 2.25).toFixed(3));
        path.setAttribute("stroke", penColor);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke-linecap", "round");
        svg.appendChild(path);
      }
    }, (point, { penColor, dotSize, minWidth, maxWidth }) => {
      const circle = document.createElement("circle");
      const size = dotSize > 0 ? dotSize : (minWidth + maxWidth) / 2;
      circle.setAttribute("r", size.toString());
      circle.setAttribute("cx", point.x.toString());
      circle.setAttribute("cy", point.y.toString());
      circle.setAttribute("fill", penColor);
      svg.appendChild(circle);
    });
    return svg.outerHTML;
  }
};

// resources/js/index.js
function signaturePadFormComponent({
  backgroundColor,
  backgroundColorOnDark,
  confirmable,
  disabled,
  dotSize,
  exportBackgroundColor,
  exportPenColor,
  filename,
  maxWidth,
  minDistance,
  minWidth,
  penColor,
  penColorOnDark,
  state,
  throttle: throttle2,
  velocityFilterWeight
}) {
  return {
    state,
    previousState: state,
    dirty: false,
    confirmed: false,
    /** @type {SignaturePad} */
    signaturePad: null,
    initSignaturePad() {
      this.signaturePad = new SignaturePad(this.$refs.canvas, {
        backgroundColor,
        dotSize,
        maxWidth,
        minDistance,
        minWidth,
        penColor,
        throttle: throttle2,
        velocityFilterWeight
      });
      this.$refs.clear && this.$refs.clear.addEventListener("click", (e) => {
        e.preventDefault();
        this.clear();
      });
      this.$refs.undo && this.$refs.undo.addEventListener("click", (e) => {
        e.preventDefault();
        this.undo();
      });
      if (disabled) {
        this.signaturePad.off();
      }
      this.watchState();
      this.watchResize();
      this.watchTheme();
      if (state.initialValue) {
        this.signaturePad.fromDataURL(state.initialValue);
        this.signaturePad.addEventListener("beginStroke", () => {
          this.signaturePad.clear();
        }, { once: true });
      }
    },
    clear() {
      this.signaturePad.clear();
      this.state = null;
      this.confirmed = false;
      this.dirty = false;
      this.signaturePad.on();
    },
    undo() {
      const data = this.signaturePad.toData();
      if (data.length) {
        data.pop();
        this.signaturePad.fromData(data);
      }
      if (!data.length) {
        this.state = null;
      }
      this.confirmed = false;
      this.dirty = data.length > 0;
      this.signaturePad.on();
    },
    done() {
      const { data: exportedData, canvasBackgroundColor, canvasPenColor } = this.prepareToExport();
      this.signaturePad.fromData(exportedData);
      this.previousState = this.state;
      this.state = this.signaturePad.toDataURL();
      if (confirmable) {
        this.confirmed = true;
        this.signaturePad.off();
      }
      const { data: restoredData } = this.restoreFromExport(exportedData, canvasBackgroundColor, canvasPenColor);
      this.signaturePad.fromData(restoredData);
    },
    downloadAs(type, extension) {
      const { data: exportedData, canvasBackgroundColor, canvasPenColor } = this.prepareToExport();
      this.signaturePad.fromData(exportedData);
      this.download(
        this.signaturePad.toDataURL(type, { includeBackgroundColor: true }),
        `${filename}.${extension}`
      );
      const { data: restoredData } = this.restoreFromExport(exportedData, canvasBackgroundColor, canvasPenColor);
      this.signaturePad.fromData(restoredData);
    },
    watchState() {
      this.signaturePad.addEventListener("endStroke", (e) => {
        this.dirty = true;
        if (confirmable) {
          return;
        }
        this.done();
      }, { once: false });
      this.$watch("confirmed", (confirmed) => {
        if (confirmable && !confirmed) {
          this.state = null;
        }
      });
    },
    watchResize() {
      window.addEventListener("resize", () => this.resizeCanvas);
      this.resizeCanvas();
    },
    /**
     * To correctly handle canvas on low and high DPI screens one has to take devicePixelRatio into account and scale the canvas accordingly.
     */
    resizeCanvas() {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      this.$refs.canvas.width = this.$refs.canvas.offsetWidth * ratio;
      this.$refs.canvas.height = this.$refs.canvas.offsetHeight * ratio;
      this.$refs.canvas.getContext("2d").scale(ratio, ratio);
      this.signaturePad.clear();
    },
    watchTheme() {
      let theme;
      if (this.$store.hasOwnProperty("theme")) {
        window.addEventListener("theme-changed", (e) => this.onThemeChanged(e.detail));
        theme = this.$store.theme;
      } else {
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => this.onThemeChanged(e.matches ? "dark" : "light"));
        theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      }
      this.onThemeChanged(theme);
    },
    /**
     * Update the signature pad's pen color and background color when the theme changes.
     * @param {'dark'|'light'} theme
     */
    onThemeChanged(theme) {
      this.signaturePad.penColor = theme === "dark" ? penColorOnDark ?? penColor : penColor;
      this.signaturePad.backgroundColor = theme === "dark" ? backgroundColorOnDark ?? backgroundColor : backgroundColor;
      if (!this.signaturePad.toData().length) {
        return;
      }
      const data = this.signaturePad.toData();
      data.map((d) => {
        d.penColor = theme === "dark" ? penColorOnDark ?? penColor : penColor;
        d.backgroundColor = theme === "dark" ? backgroundColorOnDark ?? backgroundColor : backgroundColor;
        return d;
      });
      this.signaturePad.clear();
      this.signaturePad.fromData(data);
    },
    prepareToExport() {
      const data = this.signaturePad.toData();
      const canvasBackgroundColor = this.signaturePad.backgroundColor;
      const canvasPenColor = this.signaturePad.penColor;
      this.signaturePad.backgroundColor = exportBackgroundColor ?? this.signaturePad.backgroundColor;
      data.map((d) => d.penColor = exportPenColor ?? d.penColor);
      return {
        data,
        canvasBackgroundColor,
        canvasPenColor
      };
    },
    restoreFromExport(data, canvasBackgroundColor, canvasPenColor) {
      this.signaturePad.backgroundColor = canvasBackgroundColor;
      data.map((d) => d.penColor = canvasPenColor);
      return {
        data
      };
    },
    download(data, filename2) {
      const link = document.createElement("a");
      link.download = filename2;
      link.href = data;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    },
    eventListeners: {
      ["@reload-signature-component.window"](event) {
        this.initSignaturePad();
      }
    }
  };
}
export {
  signaturePadFormComponent as default
};
/*! Bundled license information:

signature_pad/dist/signature_pad.js:
  (*!
   * Signature Pad v5.0.7 | https://github.com/szimek/signature_pad
   * (c) 2025 Szymon Nowak | Released under the MIT license
   *)
*/
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vbm9kZV9tb2R1bGVzL3NpZ25hdHVyZV9wYWQvc3JjL3BvaW50LnRzIiwgIi4uLy4uL25vZGVfbW9kdWxlcy9zaWduYXR1cmVfcGFkL3NyYy9iZXppZXIudHMiLCAiLi4vLi4vbm9kZV9tb2R1bGVzL3NpZ25hdHVyZV9wYWQvc3JjL3NpZ25hdHVyZV9ldmVudF90YXJnZXQudHMiLCAiLi4vLi4vbm9kZV9tb2R1bGVzL3NpZ25hdHVyZV9wYWQvc3JjL3Rocm90dGxlLnRzIiwgIi4uLy4uL25vZGVfbW9kdWxlcy9zaWduYXR1cmVfcGFkL3NyYy9zaWduYXR1cmVfcGFkLnRzIiwgIi4uL2pzL2luZGV4LmpzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyIvLyBJbnRlcmZhY2UgZm9yIHBvaW50IGRhdGEgc3RydWN0dXJlIHVzZWQgZS5nLiBpbiBTaWduYXR1cmVQYWQjZnJvbURhdGEgbWV0aG9kXG5leHBvcnQgaW50ZXJmYWNlIEJhc2ljUG9pbnQge1xuICB4OiBudW1iZXI7XG4gIHk6IG51bWJlcjtcbiAgcHJlc3N1cmU6IG51bWJlcjtcbiAgdGltZTogbnVtYmVyO1xufVxuXG5leHBvcnQgY2xhc3MgUG9pbnQgaW1wbGVtZW50cyBCYXNpY1BvaW50IHtcbiAgcHVibGljIHg6IG51bWJlcjtcbiAgcHVibGljIHk6IG51bWJlcjtcbiAgcHVibGljIHByZXNzdXJlOiBudW1iZXI7XG4gIHB1YmxpYyB0aW1lOiBudW1iZXI7XG5cbiAgY29uc3RydWN0b3IoeDogbnVtYmVyLCB5OiBudW1iZXIsIHByZXNzdXJlPzogbnVtYmVyLCB0aW1lPzogbnVtYmVyKSB7XG4gICAgaWYgKGlzTmFOKHgpIHx8IGlzTmFOKHkpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYFBvaW50IGlzIGludmFsaWQ6ICgke3h9LCAke3l9KWApO1xuICAgIH1cbiAgICB0aGlzLnggPSAreDtcbiAgICB0aGlzLnkgPSAreTtcbiAgICB0aGlzLnByZXNzdXJlID0gcHJlc3N1cmUgfHwgMDtcbiAgICB0aGlzLnRpbWUgPSB0aW1lIHx8IERhdGUubm93KCk7XG4gIH1cblxuICBwdWJsaWMgZGlzdGFuY2VUbyhzdGFydDogQmFzaWNQb2ludCk6IG51bWJlciB7XG4gICAgcmV0dXJuIE1hdGguc3FydChcbiAgICAgIE1hdGgucG93KHRoaXMueCAtIHN0YXJ0LngsIDIpICsgTWF0aC5wb3codGhpcy55IC0gc3RhcnQueSwgMiksXG4gICAgKTtcbiAgfVxuXG4gIHB1YmxpYyBlcXVhbHMob3RoZXI6IEJhc2ljUG9pbnQpOiBib29sZWFuIHtcbiAgICByZXR1cm4gKFxuICAgICAgdGhpcy54ID09PSBvdGhlci54ICYmXG4gICAgICB0aGlzLnkgPT09IG90aGVyLnkgJiZcbiAgICAgIHRoaXMucHJlc3N1cmUgPT09IG90aGVyLnByZXNzdXJlICYmXG4gICAgICB0aGlzLnRpbWUgPT09IG90aGVyLnRpbWVcbiAgICApO1xuICB9XG5cbiAgcHVibGljIHZlbG9jaXR5RnJvbShzdGFydDogQmFzaWNQb2ludCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMudGltZSAhPT0gc3RhcnQudGltZVxuICAgICAgPyB0aGlzLmRpc3RhbmNlVG8oc3RhcnQpIC8gKHRoaXMudGltZSAtIHN0YXJ0LnRpbWUpXG4gICAgICA6IDA7XG4gIH1cbn1cbiIsICJpbXBvcnQgeyBCYXNpY1BvaW50LCBQb2ludCB9IGZyb20gJy4vcG9pbnQnO1xuXG5leHBvcnQgY2xhc3MgQmV6aWVyIHtcbiAgcHVibGljIHN0YXRpYyBmcm9tUG9pbnRzKFxuICAgIHBvaW50czogUG9pbnRbXSxcbiAgICB3aWR0aHM6IHsgc3RhcnQ6IG51bWJlcjsgZW5kOiBudW1iZXIgfSxcbiAgKTogQmV6aWVyIHtcbiAgICBjb25zdCBjMiA9IHRoaXMuY2FsY3VsYXRlQ29udHJvbFBvaW50cyhwb2ludHNbMF0sIHBvaW50c1sxXSwgcG9pbnRzWzJdKS5jMjtcbiAgICBjb25zdCBjMyA9IHRoaXMuY2FsY3VsYXRlQ29udHJvbFBvaW50cyhwb2ludHNbMV0sIHBvaW50c1syXSwgcG9pbnRzWzNdKS5jMTtcblxuICAgIHJldHVybiBuZXcgQmV6aWVyKHBvaW50c1sxXSwgYzIsIGMzLCBwb2ludHNbMl0sIHdpZHRocy5zdGFydCwgd2lkdGhzLmVuZCk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBjYWxjdWxhdGVDb250cm9sUG9pbnRzKFxuICAgIHMxOiBCYXNpY1BvaW50LFxuICAgIHMyOiBCYXNpY1BvaW50LFxuICAgIHMzOiBCYXNpY1BvaW50LFxuICApOiB7XG4gICAgYzE6IEJhc2ljUG9pbnQ7XG4gICAgYzI6IEJhc2ljUG9pbnQ7XG4gIH0ge1xuICAgIGNvbnN0IGR4MSA9IHMxLnggLSBzMi54O1xuICAgIGNvbnN0IGR5MSA9IHMxLnkgLSBzMi55O1xuICAgIGNvbnN0IGR4MiA9IHMyLnggLSBzMy54O1xuICAgIGNvbnN0IGR5MiA9IHMyLnkgLSBzMy55O1xuXG4gICAgY29uc3QgbTEgPSB7IHg6IChzMS54ICsgczIueCkgLyAyLjAsIHk6IChzMS55ICsgczIueSkgLyAyLjAgfTtcbiAgICBjb25zdCBtMiA9IHsgeDogKHMyLnggKyBzMy54KSAvIDIuMCwgeTogKHMyLnkgKyBzMy55KSAvIDIuMCB9O1xuXG4gICAgY29uc3QgbDEgPSBNYXRoLnNxcnQoZHgxICogZHgxICsgZHkxICogZHkxKTtcbiAgICBjb25zdCBsMiA9IE1hdGguc3FydChkeDIgKiBkeDIgKyBkeTIgKiBkeTIpO1xuXG4gICAgY29uc3QgZHhtID0gbTEueCAtIG0yLng7XG4gICAgY29uc3QgZHltID0gbTEueSAtIG0yLnk7XG5cbiAgICBjb25zdCBrID0gbDEgKyBsMiA9PSAwID8gMCA6IGwyIC8gKGwxICsgbDIpO1xuICAgIGNvbnN0IGNtID0geyB4OiBtMi54ICsgZHhtICogaywgeTogbTIueSArIGR5bSAqIGsgfTtcblxuICAgIGNvbnN0IHR4ID0gczIueCAtIGNtLng7XG4gICAgY29uc3QgdHkgPSBzMi55IC0gY20ueTtcblxuICAgIHJldHVybiB7XG4gICAgICBjMTogbmV3IFBvaW50KG0xLnggKyB0eCwgbTEueSArIHR5KSxcbiAgICAgIGMyOiBuZXcgUG9pbnQobTIueCArIHR4LCBtMi55ICsgdHkpLFxuICAgIH07XG4gIH1cblxuICBjb25zdHJ1Y3RvcihcbiAgICBwdWJsaWMgc3RhcnRQb2ludDogUG9pbnQsXG4gICAgcHVibGljIGNvbnRyb2wyOiBCYXNpY1BvaW50LFxuICAgIHB1YmxpYyBjb250cm9sMTogQmFzaWNQb2ludCxcbiAgICBwdWJsaWMgZW5kUG9pbnQ6IFBvaW50LFxuICAgIHB1YmxpYyBzdGFydFdpZHRoOiBudW1iZXIsXG4gICAgcHVibGljIGVuZFdpZHRoOiBudW1iZXIsXG4gICkge31cblxuICAvLyBSZXR1cm5zIGFwcHJveGltYXRlZCBsZW5ndGguIENvZGUgdGFrZW4gZnJvbSBodHRwczovL3d3dy5sZW1vZGEubmV0L21hdGhzL2Jlemllci1sZW5ndGgvaW5kZXguaHRtbC5cbiAgcHVibGljIGxlbmd0aCgpOiBudW1iZXIge1xuICAgIGNvbnN0IHN0ZXBzID0gMTA7XG4gICAgbGV0IGxlbmd0aCA9IDA7XG4gICAgbGV0IHB4O1xuICAgIGxldCBweTtcblxuICAgIGZvciAobGV0IGkgPSAwOyBpIDw9IHN0ZXBzOyBpICs9IDEpIHtcbiAgICAgIGNvbnN0IHQgPSBpIC8gc3RlcHM7XG4gICAgICBjb25zdCBjeCA9IHRoaXMucG9pbnQoXG4gICAgICAgIHQsXG4gICAgICAgIHRoaXMuc3RhcnRQb2ludC54LFxuICAgICAgICB0aGlzLmNvbnRyb2wxLngsXG4gICAgICAgIHRoaXMuY29udHJvbDIueCxcbiAgICAgICAgdGhpcy5lbmRQb2ludC54LFxuICAgICAgKTtcbiAgICAgIGNvbnN0IGN5ID0gdGhpcy5wb2ludChcbiAgICAgICAgdCxcbiAgICAgICAgdGhpcy5zdGFydFBvaW50LnksXG4gICAgICAgIHRoaXMuY29udHJvbDEueSxcbiAgICAgICAgdGhpcy5jb250cm9sMi55LFxuICAgICAgICB0aGlzLmVuZFBvaW50LnksXG4gICAgICApO1xuXG4gICAgICBpZiAoaSA+IDApIHtcbiAgICAgICAgY29uc3QgeGRpZmYgPSBjeCAtIChweCBhcyBudW1iZXIpO1xuICAgICAgICBjb25zdCB5ZGlmZiA9IGN5IC0gKHB5IGFzIG51bWJlcik7XG5cbiAgICAgICAgbGVuZ3RoICs9IE1hdGguc3FydCh4ZGlmZiAqIHhkaWZmICsgeWRpZmYgKiB5ZGlmZik7XG4gICAgICB9XG5cbiAgICAgIHB4ID0gY3g7XG4gICAgICBweSA9IGN5O1xuICAgIH1cblxuICAgIHJldHVybiBsZW5ndGg7XG4gIH1cblxuICAvLyBDYWxjdWxhdGUgcGFyYW1ldHJpYyB2YWx1ZSBvZiB4IG9yIHkgZ2l2ZW4gdCBhbmQgdGhlIGZvdXIgcG9pbnQgY29vcmRpbmF0ZXMgb2YgYSBjdWJpYyBiZXppZXIgY3VydmUuXG4gIHByaXZhdGUgcG9pbnQoXG4gICAgdDogbnVtYmVyLFxuICAgIHN0YXJ0OiBudW1iZXIsXG4gICAgYzE6IG51bWJlcixcbiAgICBjMjogbnVtYmVyLFxuICAgIGVuZDogbnVtYmVyLFxuICApOiBudW1iZXIge1xuICAgIC8vIHByZXR0aWVyLWlnbm9yZVxuICAgIHJldHVybiAoICAgICAgIHN0YXJ0ICogKDEuMCAtIHQpICogKDEuMCAtIHQpICAqICgxLjAgLSB0KSlcbiAgICAgICAgICsgKDMuMCAqICBjMSAgICAqICgxLjAgLSB0KSAqICgxLjAgLSB0KSAgKiB0KVxuICAgICAgICAgKyAoMy4wICogIGMyICAgICogKDEuMCAtIHQpICogdCAgICAgICAgICAqIHQpXG4gICAgICAgICArICggICAgICAgZW5kICAgKiB0ICAgICAgICAgKiB0ICAgICAgICAgICogdCk7XG4gIH1cbn1cbiIsICJleHBvcnQgY2xhc3MgU2lnbmF0dXJlRXZlbnRUYXJnZXQge1xuICAvKiB0c2xpbnQ6ZGlzYWJsZTogdmFyaWFibGUtbmFtZSAqL1xuICBwcml2YXRlIF9ldDogRXZlbnRUYXJnZXQ7XG4gIC8qIHRzbGludDplbmFibGU6IHZhcmlhYmxlLW5hbWUgKi9cblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0cnkge1xuICAgICAgdGhpcy5fZXQgPSBuZXcgRXZlbnRUYXJnZXQoKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIFVzaW5nIGRvY3VtZW50IGFzIEV2ZW50VGFyZ2V0IHRvIHN1cHBvcnQgaU9TIDEzIGFuZCBvbGRlci5cbiAgICAgIC8vIEJlY2F1c2UgRXZlbnRUYXJnZXQgY29uc3RydWN0b3IganVzdCBleGlzdHMgYXQgaU9TIDE0IGFuZCBsYXRlci5cbiAgICAgIHRoaXMuX2V0ID0gZG9jdW1lbnQ7XG4gICAgfVxuICB9XG5cbiAgYWRkRXZlbnRMaXN0ZW5lcihcbiAgICB0eXBlOiBzdHJpbmcsXG4gICAgbGlzdGVuZXI6IEV2ZW50TGlzdGVuZXJPckV2ZW50TGlzdGVuZXJPYmplY3QgfCBudWxsLFxuICAgIG9wdGlvbnM/OiBib29sZWFuIHwgQWRkRXZlbnRMaXN0ZW5lck9wdGlvbnMsXG4gICk6IHZvaWQge1xuICAgIHRoaXMuX2V0LmFkZEV2ZW50TGlzdGVuZXIodHlwZSwgbGlzdGVuZXIsIG9wdGlvbnMpO1xuICB9XG5cbiAgZGlzcGF0Y2hFdmVudChldmVudDogRXZlbnQpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5fZXQuZGlzcGF0Y2hFdmVudChldmVudCk7XG4gIH1cblxuICByZW1vdmVFdmVudExpc3RlbmVyKFxuICAgIHR5cGU6IHN0cmluZyxcbiAgICBjYWxsYmFjazogRXZlbnRMaXN0ZW5lck9yRXZlbnRMaXN0ZW5lck9iamVjdCB8IG51bGwsXG4gICAgb3B0aW9ucz86IGJvb2xlYW4gfCBFdmVudExpc3RlbmVyT3B0aW9ucyxcbiAgKTogdm9pZCB7XG4gICAgdGhpcy5fZXQucmVtb3ZlRXZlbnRMaXN0ZW5lcih0eXBlLCBjYWxsYmFjaywgb3B0aW9ucyk7XG4gIH1cbn1cbiIsICIvKiBlc2xpbnQtZGlzYWJsZSBAdHlwZXNjcmlwdC1lc2xpbnQvbm8tZXhwbGljaXQtYW55LCBAdHlwZXNjcmlwdC1lc2xpbnQvbm8tdGhpcy1hbGlhcyAqL1xuLy8gU2xpZ2h0bHkgc2ltcGxpZmllZCB2ZXJzaW9uIG9mIGh0dHA6Ly9zdGFja292ZXJmbG93LmNvbS9hLzI3MDc4NDAxLzgxNTUwN1xuXG5leHBvcnQgZnVuY3Rpb24gdGhyb3R0bGUoXG4gIGZuOiAoLi4uYXJnczogYW55W10pID0+IGFueSxcbiAgd2FpdCA9IDI1MCxcbik6ICh0aGlzOiBhbnksIC4uLmFyZ3M6IGFueVtdKSA9PiBhbnkge1xuICBsZXQgcHJldmlvdXMgPSAwO1xuICBsZXQgdGltZW91dDogbnVtYmVyIHwgbnVsbCA9IG51bGw7XG4gIGxldCByZXN1bHQ6IGFueTtcbiAgbGV0IHN0b3JlZENvbnRleHQ6IGFueTtcbiAgbGV0IHN0b3JlZEFyZ3M6IGFueVtdO1xuXG4gIGNvbnN0IGxhdGVyID0gKCk6IHZvaWQgPT4ge1xuICAgIHByZXZpb3VzID0gRGF0ZS5ub3coKTtcbiAgICB0aW1lb3V0ID0gbnVsbDtcbiAgICByZXN1bHQgPSBmbi5hcHBseShzdG9yZWRDb250ZXh0LCBzdG9yZWRBcmdzKTtcblxuICAgIGlmICghdGltZW91dCkge1xuICAgICAgc3RvcmVkQ29udGV4dCA9IG51bGw7XG4gICAgICBzdG9yZWRBcmdzID0gW107XG4gICAgfVxuICB9O1xuXG4gIHJldHVybiBmdW5jdGlvbiB3cmFwcGVyKHRoaXM6IGFueSwgLi4uYXJnczogYW55W10pOiBhbnkge1xuICAgIGNvbnN0IG5vdyA9IERhdGUubm93KCk7XG4gICAgY29uc3QgcmVtYWluaW5nID0gd2FpdCAtIChub3cgLSBwcmV2aW91cyk7XG5cbiAgICBzdG9yZWRDb250ZXh0ID0gdGhpcztcbiAgICBzdG9yZWRBcmdzID0gYXJncztcblxuICAgIGlmIChyZW1haW5pbmcgPD0gMCB8fCByZW1haW5pbmcgPiB3YWl0KSB7XG4gICAgICBpZiAodGltZW91dCkge1xuICAgICAgICBjbGVhclRpbWVvdXQodGltZW91dCk7XG4gICAgICAgIHRpbWVvdXQgPSBudWxsO1xuICAgICAgfVxuXG4gICAgICBwcmV2aW91cyA9IG5vdztcbiAgICAgIHJlc3VsdCA9IGZuLmFwcGx5KHN0b3JlZENvbnRleHQsIHN0b3JlZEFyZ3MpO1xuXG4gICAgICBpZiAoIXRpbWVvdXQpIHtcbiAgICAgICAgc3RvcmVkQ29udGV4dCA9IG51bGw7XG4gICAgICAgIHN0b3JlZEFyZ3MgPSBbXTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKCF0aW1lb3V0KSB7XG4gICAgICB0aW1lb3V0ID0gd2luZG93LnNldFRpbWVvdXQobGF0ZXIsIHJlbWFpbmluZyk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHJlc3VsdDtcbiAgfTtcbn1cbiIsICIvKipcbiAqIFRoZSBtYWluIGlkZWEgYW5kIHNvbWUgcGFydHMgb2YgdGhlIGNvZGUgKGUuZy4gZHJhd2luZyB2YXJpYWJsZSB3aWR0aCBCw6l6aWVyIGN1cnZlKSBhcmUgdGFrZW4gZnJvbTpcbiAqIGh0dHA6Ly9jb3JuZXIuc3F1YXJldXAuY29tLzIwMTIvMDcvc21vb3RoZXItc2lnbmF0dXJlcy5odG1sXG4gKlxuICogSW1wbGVtZW50YXRpb24gb2YgaW50ZXJwb2xhdGlvbiB1c2luZyBjdWJpYyBCw6l6aWVyIGN1cnZlcyBpcyB0YWtlbiBmcm9tOlxuICogaHR0cHM6Ly93ZWIuYXJjaGl2ZS5vcmcvd2ViLzIwMTYwMzIzMjEzNDMzL2h0dHA6Ly93d3cuYmVua25vd3Njb2RlLmNvbS8yMDEyLzA5L3BhdGgtaW50ZXJwb2xhdGlvbi11c2luZy1jdWJpYy1iZXppZXJfOTc0Mi5odG1sXG4gKlxuICogQWxnb3JpdGhtIGZvciBhcHByb3hpbWF0ZWQgbGVuZ3RoIG9mIGEgQsOpemllciBjdXJ2ZSBpcyB0YWtlbiBmcm9tOlxuICogaHR0cDovL3d3dy5sZW1vZGEubmV0L21hdGhzL2Jlemllci1sZW5ndGgvaW5kZXguaHRtbFxuICovXG5cbmltcG9ydCB7IEJlemllciB9IGZyb20gJy4vYmV6aWVyJztcbmltcG9ydCB7IEJhc2ljUG9pbnQsIFBvaW50IH0gZnJvbSAnLi9wb2ludCc7XG5pbXBvcnQgeyBTaWduYXR1cmVFdmVudFRhcmdldCB9IGZyb20gJy4vc2lnbmF0dXJlX2V2ZW50X3RhcmdldCc7XG5pbXBvcnQgeyB0aHJvdHRsZSB9IGZyb20gJy4vdGhyb3R0bGUnO1xuXG5leHBvcnQgeyBCYXNpY1BvaW50IH0gZnJvbSAnLi9wb2ludCc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgU2lnbmF0dXJlRXZlbnQge1xuICBldmVudDogTW91c2VFdmVudCB8IFRvdWNoRXZlbnQgfCBQb2ludGVyRXZlbnQ7XG4gIHR5cGU6IHN0cmluZztcbiAgeDogbnVtYmVyO1xuICB5OiBudW1iZXI7XG4gIHByZXNzdXJlOiBudW1iZXI7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgRnJvbURhdGFPcHRpb25zIHtcbiAgY2xlYXI/OiBib29sZWFuO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFRvU1ZHT3B0aW9ucyB7XG4gIGluY2x1ZGVCYWNrZ3JvdW5kQ29sb3I/OiBib29sZWFuO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFBvaW50R3JvdXBPcHRpb25zIHtcbiAgZG90U2l6ZTogbnVtYmVyO1xuICBtaW5XaWR0aDogbnVtYmVyO1xuICBtYXhXaWR0aDogbnVtYmVyO1xuICBwZW5Db2xvcjogc3RyaW5nO1xuICB2ZWxvY2l0eUZpbHRlcldlaWdodDogbnVtYmVyO1xuICAvKipcbiAgICogVGhpcyBpcyB0aGUgZ2xvYmFsQ29tcG9zaXRlT3BlcmF0aW9uIGZvciB0aGUgbGluZS5cbiAgICogKmRlZmF1bHQ6ICdzb3VyY2Utb3ZlcicqXG4gICAqIEBzZWUgaHR0cHM6Ly9kZXZlbG9wZXIubW96aWxsYS5vcmcvZW4tVVMvZG9jcy9XZWIvQVBJL0NhbnZhc1JlbmRlcmluZ0NvbnRleHQyRC9nbG9iYWxDb21wb3NpdGVPcGVyYXRpb25cbiAgICovXG4gIGNvbXBvc2l0ZU9wZXJhdGlvbjogR2xvYmFsQ29tcG9zaXRlT3BlcmF0aW9uO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIE9wdGlvbnMgZXh0ZW5kcyBQYXJ0aWFsPFBvaW50R3JvdXBPcHRpb25zPiB7XG4gIG1pbkRpc3RhbmNlPzogbnVtYmVyO1xuICBiYWNrZ3JvdW5kQ29sb3I/OiBzdHJpbmc7XG4gIHRocm90dGxlPzogbnVtYmVyO1xuICBjYW52YXNDb250ZXh0T3B0aW9ucz86IENhbnZhc1JlbmRlcmluZ0NvbnRleHQyRFNldHRpbmdzO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFBvaW50R3JvdXAgZXh0ZW5kcyBQb2ludEdyb3VwT3B0aW9ucyB7XG4gIHBvaW50czogQmFzaWNQb2ludFtdO1xufVxuXG5leHBvcnQgZGVmYXVsdCBjbGFzcyBTaWduYXR1cmVQYWQgZXh0ZW5kcyBTaWduYXR1cmVFdmVudFRhcmdldCB7XG4gIC8vIFB1YmxpYyBzdHVmZlxuICBwdWJsaWMgZG90U2l6ZTogbnVtYmVyO1xuICBwdWJsaWMgbWluV2lkdGg6IG51bWJlcjtcbiAgcHVibGljIG1heFdpZHRoOiBudW1iZXI7XG4gIHB1YmxpYyBwZW5Db2xvcjogc3RyaW5nO1xuICBwdWJsaWMgbWluRGlzdGFuY2U6IG51bWJlcjtcbiAgcHVibGljIHZlbG9jaXR5RmlsdGVyV2VpZ2h0OiBudW1iZXI7XG4gIHB1YmxpYyBjb21wb3NpdGVPcGVyYXRpb246IEdsb2JhbENvbXBvc2l0ZU9wZXJhdGlvbjtcbiAgcHVibGljIGJhY2tncm91bmRDb2xvcjogc3RyaW5nO1xuICBwdWJsaWMgdGhyb3R0bGU6IG51bWJlcjtcbiAgcHVibGljIGNhbnZhc0NvbnRleHRPcHRpb25zOiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkRTZXR0aW5ncztcblxuICAvLyBQcml2YXRlIHN0dWZmXG4gIC8qIHRzbGludDpkaXNhYmxlOiB2YXJpYWJsZS1uYW1lICovXG4gIHByaXZhdGUgX2N0eDogQ2FudmFzUmVuZGVyaW5nQ29udGV4dDJEO1xuICBwcml2YXRlIF9kcmF3aW5nU3Ryb2tlID0gZmFsc2U7XG4gIHByaXZhdGUgX2lzRW1wdHkgPSB0cnVlO1xuICBwcml2YXRlIF9sYXN0UG9pbnRzOiBQb2ludFtdID0gW107IC8vIFN0b3JlcyB1cCB0byA0IG1vc3QgcmVjZW50IHBvaW50czsgdXNlZCB0byBnZW5lcmF0ZSBhIG5ldyBjdXJ2ZVxuICBwcml2YXRlIF9kYXRhOiBQb2ludEdyb3VwW10gPSBbXTsgLy8gU3RvcmVzIGFsbCBwb2ludHMgaW4gZ3JvdXBzIChvbmUgZ3JvdXAgcGVyIGxpbmUgb3IgZG90KVxuICBwcml2YXRlIF9sYXN0VmVsb2NpdHkgPSAwO1xuICBwcml2YXRlIF9sYXN0V2lkdGggPSAwO1xuICBwcml2YXRlIF9zdHJva2VNb3ZlVXBkYXRlOiAoZXZlbnQ6IFNpZ25hdHVyZUV2ZW50KSA9PiB2b2lkO1xuICAvKiB0c2xpbnQ6ZW5hYmxlOiB2YXJpYWJsZS1uYW1lICovXG5cbiAgY29uc3RydWN0b3IoXG4gICAgcHJpdmF0ZSBjYW52YXM6IEhUTUxDYW52YXNFbGVtZW50LFxuICAgIG9wdGlvbnM6IE9wdGlvbnMgPSB7fSxcbiAgKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLnZlbG9jaXR5RmlsdGVyV2VpZ2h0ID0gb3B0aW9ucy52ZWxvY2l0eUZpbHRlcldlaWdodCB8fCAwLjc7XG4gICAgdGhpcy5taW5XaWR0aCA9IG9wdGlvbnMubWluV2lkdGggfHwgMC41O1xuICAgIHRoaXMubWF4V2lkdGggPSBvcHRpb25zLm1heFdpZHRoIHx8IDIuNTtcblxuICAgIC8vIFdlIG5lZWQgdG8gaGFuZGxlIDAgdmFsdWUsIHNvIHVzZSBgPz9gIGluc3RlYWQgb2YgYHx8YFxuICAgIHRoaXMudGhyb3R0bGUgPSBvcHRpb25zLnRocm90dGxlID8/IDE2OyAvLyBpbiBtaWxsaXNlY29uZHNcbiAgICB0aGlzLm1pbkRpc3RhbmNlID0gb3B0aW9ucy5taW5EaXN0YW5jZSA/PyA1OyAvLyBpbiBwaXhlbHNcbiAgICB0aGlzLmRvdFNpemUgPSBvcHRpb25zLmRvdFNpemUgfHwgMDtcbiAgICB0aGlzLnBlbkNvbG9yID0gb3B0aW9ucy5wZW5Db2xvciB8fCAnYmxhY2snO1xuICAgIHRoaXMuYmFja2dyb3VuZENvbG9yID0gb3B0aW9ucy5iYWNrZ3JvdW5kQ29sb3IgfHwgJ3JnYmEoMCwwLDAsMCknO1xuICAgIHRoaXMuY29tcG9zaXRlT3BlcmF0aW9uID0gb3B0aW9ucy5jb21wb3NpdGVPcGVyYXRpb24gfHwgJ3NvdXJjZS1vdmVyJztcbiAgICB0aGlzLmNhbnZhc0NvbnRleHRPcHRpb25zID0gb3B0aW9ucy5jYW52YXNDb250ZXh0T3B0aW9ucyA/PyB7fTtcblxuICAgIHRoaXMuX3N0cm9rZU1vdmVVcGRhdGUgPSB0aGlzLnRocm90dGxlXG4gICAgICA/IHRocm90dGxlKFNpZ25hdHVyZVBhZC5wcm90b3R5cGUuX3N0cm9rZVVwZGF0ZSwgdGhpcy50aHJvdHRsZSlcbiAgICAgIDogU2lnbmF0dXJlUGFkLnByb3RvdHlwZS5fc3Ryb2tlVXBkYXRlO1xuICAgIHRoaXMuX2N0eCA9IGNhbnZhcy5nZXRDb250ZXh0KFxuICAgICAgJzJkJyxcbiAgICAgIHRoaXMuY2FudmFzQ29udGV4dE9wdGlvbnMsXG4gICAgKSBhcyBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQ7XG5cbiAgICB0aGlzLmNsZWFyKCk7XG5cbiAgICAvLyBFbmFibGUgbW91c2UgYW5kIHRvdWNoIGV2ZW50IGhhbmRsZXJzXG4gICAgdGhpcy5vbigpO1xuICB9XG5cbiAgcHVibGljIGNsZWFyKCk6IHZvaWQge1xuICAgIGNvbnN0IHsgX2N0eDogY3R4LCBjYW52YXMgfSA9IHRoaXM7XG5cbiAgICAvLyBDbGVhciBjYW52YXMgdXNpbmcgYmFja2dyb3VuZCBjb2xvclxuICAgIGN0eC5maWxsU3R5bGUgPSB0aGlzLmJhY2tncm91bmRDb2xvcjtcbiAgICBjdHguY2xlYXJSZWN0KDAsIDAsIGNhbnZhcy53aWR0aCwgY2FudmFzLmhlaWdodCk7XG4gICAgY3R4LmZpbGxSZWN0KDAsIDAsIGNhbnZhcy53aWR0aCwgY2FudmFzLmhlaWdodCk7XG5cbiAgICB0aGlzLl9kYXRhID0gW107XG4gICAgdGhpcy5fcmVzZXQodGhpcy5fZ2V0UG9pbnRHcm91cE9wdGlvbnMoKSk7XG4gICAgdGhpcy5faXNFbXB0eSA9IHRydWU7XG4gIH1cblxuICBwdWJsaWMgZnJvbURhdGFVUkwoXG4gICAgZGF0YVVybDogc3RyaW5nLFxuICAgIG9wdGlvbnM6IHtcbiAgICAgIHJhdGlvPzogbnVtYmVyO1xuICAgICAgd2lkdGg/OiBudW1iZXI7XG4gICAgICBoZWlnaHQ/OiBudW1iZXI7XG4gICAgICB4T2Zmc2V0PzogbnVtYmVyO1xuICAgICAgeU9mZnNldD86IG51bWJlcjtcbiAgICB9ID0ge30sXG4gICk6IFByb21pc2U8dm9pZD4ge1xuICAgIHJldHVybiBuZXcgUHJvbWlzZSgocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XG4gICAgICBjb25zdCBpbWFnZSA9IG5ldyBJbWFnZSgpO1xuICAgICAgY29uc3QgcmF0aW8gPSBvcHRpb25zLnJhdGlvIHx8IHdpbmRvdy5kZXZpY2VQaXhlbFJhdGlvIHx8IDE7XG4gICAgICBjb25zdCB3aWR0aCA9IG9wdGlvbnMud2lkdGggfHwgdGhpcy5jYW52YXMud2lkdGggLyByYXRpbztcbiAgICAgIGNvbnN0IGhlaWdodCA9IG9wdGlvbnMuaGVpZ2h0IHx8IHRoaXMuY2FudmFzLmhlaWdodCAvIHJhdGlvO1xuICAgICAgY29uc3QgeE9mZnNldCA9IG9wdGlvbnMueE9mZnNldCB8fCAwO1xuICAgICAgY29uc3QgeU9mZnNldCA9IG9wdGlvbnMueU9mZnNldCB8fCAwO1xuXG4gICAgICB0aGlzLl9yZXNldCh0aGlzLl9nZXRQb2ludEdyb3VwT3B0aW9ucygpKTtcblxuICAgICAgaW1hZ2Uub25sb2FkID0gKCk6IHZvaWQgPT4ge1xuICAgICAgICB0aGlzLl9jdHguZHJhd0ltYWdlKGltYWdlLCB4T2Zmc2V0LCB5T2Zmc2V0LCB3aWR0aCwgaGVpZ2h0KTtcbiAgICAgICAgcmVzb2x2ZSgpO1xuICAgICAgfTtcbiAgICAgIGltYWdlLm9uZXJyb3IgPSAoZXJyb3IpOiB2b2lkID0+IHtcbiAgICAgICAgcmVqZWN0KGVycm9yKTtcbiAgICAgIH07XG4gICAgICBpbWFnZS5jcm9zc09yaWdpbiA9ICdhbm9ueW1vdXMnO1xuICAgICAgaW1hZ2Uuc3JjID0gZGF0YVVybDtcblxuICAgICAgdGhpcy5faXNFbXB0eSA9IGZhbHNlO1xuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIHRvRGF0YVVSTChcbiAgICB0eXBlOiAnaW1hZ2Uvc3ZnK3htbCcsXG4gICAgZW5jb2Rlck9wdGlvbnM/OiBUb1NWR09wdGlvbnMsXG4gICk6IHN0cmluZztcbiAgcHVibGljIHRvRGF0YVVSTCh0eXBlPzogc3RyaW5nLCBlbmNvZGVyT3B0aW9ucz86IG51bWJlcik6IHN0cmluZztcbiAgcHVibGljIHRvRGF0YVVSTChcbiAgICB0eXBlID0gJ2ltYWdlL3BuZycsXG4gICAgZW5jb2Rlck9wdGlvbnM/OiBudW1iZXIgfCBUb1NWR09wdGlvbnMgfCB1bmRlZmluZWQsXG4gICk6IHN0cmluZyB7XG4gICAgc3dpdGNoICh0eXBlKSB7XG4gICAgICBjYXNlICdpbWFnZS9zdmcreG1sJzpcbiAgICAgICAgaWYgKHR5cGVvZiBlbmNvZGVyT3B0aW9ucyAhPT0gJ29iamVjdCcpIHtcbiAgICAgICAgICBlbmNvZGVyT3B0aW9ucyA9IHVuZGVmaW5lZDtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gYGRhdGE6aW1hZ2Uvc3ZnK3htbDtiYXNlNjQsJHtidG9hKFxuICAgICAgICAgIHRoaXMudG9TVkcoZW5jb2Rlck9wdGlvbnMgYXMgVG9TVkdPcHRpb25zKSxcbiAgICAgICAgKX1gO1xuICAgICAgZGVmYXVsdDpcbiAgICAgICAgaWYgKHR5cGVvZiBlbmNvZGVyT3B0aW9ucyAhPT0gJ251bWJlcicpIHtcbiAgICAgICAgICBlbmNvZGVyT3B0aW9ucyA9IHVuZGVmaW5lZDtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gdGhpcy5jYW52YXMudG9EYXRhVVJMKHR5cGUsIGVuY29kZXJPcHRpb25zKTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgb24oKTogdm9pZCB7XG4gICAgLy8gRGlzYWJsZSBwYW5uaW5nL3pvb21pbmcgd2hlbiB0b3VjaGluZyBjYW52YXMgZWxlbWVudFxuICAgIHRoaXMuY2FudmFzLnN0eWxlLnRvdWNoQWN0aW9uID0gJ25vbmUnO1xuICAgICh0aGlzLmNhbnZhcy5zdHlsZSBhcyBDU1NTdHlsZURlY2xhcmF0aW9uICYgeyBtc1RvdWNoQWN0aW9uOiBzdHJpbmcgfCBudWxsIH0pLm1zVG91Y2hBY3Rpb24gPSAnbm9uZSc7XG4gICAgdGhpcy5jYW52YXMuc3R5bGUudXNlclNlbGVjdCA9ICdub25lJztcblxuICAgIGNvbnN0IGlzSU9TID1cbiAgICAgIC9NYWNpbnRvc2gvLnRlc3QobmF2aWdhdG9yLnVzZXJBZ2VudCkgJiYgJ29udG91Y2hzdGFydCcgaW4gZG9jdW1lbnQ7XG5cbiAgICAvLyBUaGUgXCJTY3JpYmJsZVwiIGZlYXR1cmUgb2YgaU9TIGludGVyY2VwdHMgcG9pbnQgZXZlbnRzLiBTbyB0aGF0IHdlIGNhblxuICAgIC8vIGxvc2Ugc29tZSBvZiB0aGVtIHdoZW4gdGFwcGluZyByYXBpZGx5LiBVc2UgdG91Y2ggZXZlbnRzIGZvciBpT1NcbiAgICAvLyBwbGF0Zm9ybXMgdG8gcHJldmVudCBpdC4gU2VlXG4gICAgLy8gaHR0cHM6Ly9kZXZlbG9wZXIuYXBwbGUuY29tL2ZvcnVtcy90aHJlYWQvNjY0MTA4IGZvciBtb3JlIGluZm9ybWF0aW9uLlxuICAgIGlmICh3aW5kb3cuUG9pbnRlckV2ZW50ICYmICFpc0lPUykge1xuICAgICAgdGhpcy5faGFuZGxlUG9pbnRlckV2ZW50cygpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLl9oYW5kbGVNb3VzZUV2ZW50cygpO1xuXG4gICAgICBpZiAoJ29udG91Y2hzdGFydCcgaW4gd2luZG93KSB7XG4gICAgICAgIHRoaXMuX2hhbmRsZVRvdWNoRXZlbnRzKCk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHVibGljIG9mZigpOiB2b2lkIHtcbiAgICAvLyBFbmFibGUgcGFubmluZy96b29taW5nIHdoZW4gdG91Y2hpbmcgY2FudmFzIGVsZW1lbnRcbiAgICB0aGlzLmNhbnZhcy5zdHlsZS50b3VjaEFjdGlvbiA9ICdhdXRvJztcbiAgICAodGhpcy5jYW52YXMuc3R5bGUgYXMgQ1NTU3R5bGVEZWNsYXJhdGlvbiAmIHsgbXNUb3VjaEFjdGlvbjogc3RyaW5nIHwgbnVsbCB9KS5tc1RvdWNoQWN0aW9uID0gJ2F1dG8nO1xuICAgIHRoaXMuY2FudmFzLnN0eWxlLnVzZXJTZWxlY3QgPSAnYXV0byc7XG5cbiAgICB0aGlzLmNhbnZhcy5yZW1vdmVFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsIHRoaXMuX2hhbmRsZVBvaW50ZXJEb3duKTtcbiAgICB0aGlzLmNhbnZhcy5yZW1vdmVFdmVudExpc3RlbmVyKCdtb3VzZWRvd24nLCB0aGlzLl9oYW5kbGVNb3VzZURvd24pO1xuICAgIHRoaXMuY2FudmFzLnJlbW92ZUV2ZW50TGlzdGVuZXIoJ3RvdWNoc3RhcnQnLCB0aGlzLl9oYW5kbGVUb3VjaFN0YXJ0KTtcblxuICAgIHRoaXMuX3JlbW92ZU1vdmVVcEV2ZW50TGlzdGVuZXJzKCk7XG4gIH1cblxuICBwcml2YXRlIF9nZXRMaXN0ZW5lckZ1bmN0aW9ucygpIHtcbiAgICBjb25zdCBjYW52YXNXaW5kb3cgPVxuICAgICAgd2luZG93LmRvY3VtZW50ID09PSB0aGlzLmNhbnZhcy5vd25lckRvY3VtZW50XG4gICAgICAgID8gd2luZG93XG4gICAgICAgIDogdGhpcy5jYW52YXMub3duZXJEb2N1bWVudC5kZWZhdWx0VmlldyA/PyB0aGlzLmNhbnZhcy5vd25lckRvY3VtZW50O1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGFkZEV2ZW50TGlzdGVuZXI6IGNhbnZhc1dpbmRvdy5hZGRFdmVudExpc3RlbmVyLmJpbmQoXG4gICAgICAgIGNhbnZhc1dpbmRvdyxcbiAgICAgICkgYXMgdHlwZW9mIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyLFxuICAgICAgcmVtb3ZlRXZlbnRMaXN0ZW5lcjogY2FudmFzV2luZG93LnJlbW92ZUV2ZW50TGlzdGVuZXIuYmluZChcbiAgICAgICAgY2FudmFzV2luZG93LFxuICAgICAgKSBhcyB0eXBlb2Ygd2luZG93LnJlbW92ZUV2ZW50TGlzdGVuZXIsXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgX3JlbW92ZU1vdmVVcEV2ZW50TGlzdGVuZXJzKCk6IHZvaWQge1xuICAgIGNvbnN0IHsgcmVtb3ZlRXZlbnRMaXN0ZW5lciB9ID0gdGhpcy5fZ2V0TGlzdGVuZXJGdW5jdGlvbnMoKTtcbiAgICByZW1vdmVFdmVudExpc3RlbmVyKCdwb2ludGVybW92ZScsIHRoaXMuX2hhbmRsZVBvaW50ZXJNb3ZlKTtcbiAgICByZW1vdmVFdmVudExpc3RlbmVyKCdwb2ludGVydXAnLCB0aGlzLl9oYW5kbGVQb2ludGVyVXApO1xuXG4gICAgcmVtb3ZlRXZlbnRMaXN0ZW5lcignbW91c2Vtb3ZlJywgdGhpcy5faGFuZGxlTW91c2VNb3ZlKTtcbiAgICByZW1vdmVFdmVudExpc3RlbmVyKCdtb3VzZXVwJywgdGhpcy5faGFuZGxlTW91c2VVcCk7XG5cbiAgICByZW1vdmVFdmVudExpc3RlbmVyKCd0b3VjaG1vdmUnLCB0aGlzLl9oYW5kbGVUb3VjaE1vdmUpO1xuICAgIHJlbW92ZUV2ZW50TGlzdGVuZXIoJ3RvdWNoZW5kJywgdGhpcy5faGFuZGxlVG91Y2hFbmQpO1xuICB9XG5cbiAgcHVibGljIGlzRW1wdHkoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuX2lzRW1wdHk7XG4gIH1cblxuICBwdWJsaWMgZnJvbURhdGEoXG4gICAgcG9pbnRHcm91cHM6IFBvaW50R3JvdXBbXSxcbiAgICB7IGNsZWFyID0gdHJ1ZSB9OiBGcm9tRGF0YU9wdGlvbnMgPSB7fSxcbiAgKTogdm9pZCB7XG4gICAgaWYgKGNsZWFyKSB7XG4gICAgICB0aGlzLmNsZWFyKCk7XG4gICAgfVxuXG4gICAgdGhpcy5fZnJvbURhdGEoXG4gICAgICBwb2ludEdyb3VwcyxcbiAgICAgIHRoaXMuX2RyYXdDdXJ2ZS5iaW5kKHRoaXMpLFxuICAgICAgdGhpcy5fZHJhd0RvdC5iaW5kKHRoaXMpLFxuICAgICk7XG5cbiAgICB0aGlzLl9kYXRhID0gdGhpcy5fZGF0YS5jb25jYXQocG9pbnRHcm91cHMpO1xuICB9XG5cbiAgcHVibGljIHRvRGF0YSgpOiBQb2ludEdyb3VwW10ge1xuICAgIHJldHVybiB0aGlzLl9kYXRhO1xuICB9XG5cbiAgcHVibGljIF9pc0xlZnRCdXR0b25QcmVzc2VkKGV2ZW50OiBNb3VzZUV2ZW50LCBvbmx5PzogYm9vbGVhbik6IGJvb2xlYW4ge1xuICAgIGlmIChvbmx5KSB7XG4gICAgICByZXR1cm4gZXZlbnQuYnV0dG9ucyA9PT0gMTtcbiAgICB9XG5cbiAgICByZXR1cm4gKGV2ZW50LmJ1dHRvbnMgJiAxKSA9PT0gMTtcbiAgfVxuICBwcml2YXRlIF9wb2ludGVyRXZlbnRUb1NpZ25hdHVyZUV2ZW50KFxuICAgIGV2ZW50OiBNb3VzZUV2ZW50IHwgUG9pbnRlckV2ZW50LFxuICApOiBTaWduYXR1cmVFdmVudCB7XG4gICAgcmV0dXJuIHtcbiAgICAgIGV2ZW50OiBldmVudCxcbiAgICAgIHR5cGU6IGV2ZW50LnR5cGUsXG4gICAgICB4OiBldmVudC5jbGllbnRYLFxuICAgICAgeTogZXZlbnQuY2xpZW50WSxcbiAgICAgIHByZXNzdXJlOiAncHJlc3N1cmUnIGluIGV2ZW50ID8gZXZlbnQucHJlc3N1cmUgOiAwLFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIF90b3VjaEV2ZW50VG9TaWduYXR1cmVFdmVudChldmVudDogVG91Y2hFdmVudCk6IFNpZ25hdHVyZUV2ZW50IHtcbiAgICBjb25zdCB0b3VjaCA9IGV2ZW50LmNoYW5nZWRUb3VjaGVzWzBdO1xuICAgIHJldHVybiB7XG4gICAgICBldmVudDogZXZlbnQsXG4gICAgICB0eXBlOiBldmVudC50eXBlLFxuICAgICAgeDogdG91Y2guY2xpZW50WCxcbiAgICAgIHk6IHRvdWNoLmNsaWVudFksXG4gICAgICBwcmVzc3VyZTogdG91Y2guZm9yY2UsXG4gICAgfTtcbiAgfVxuXG4gIC8vIEV2ZW50IGhhbmRsZXJzXG4gIHByaXZhdGUgX2hhbmRsZU1vdXNlRG93biA9IChldmVudDogTW91c2VFdmVudCk6IHZvaWQgPT4ge1xuICAgIGlmICghdGhpcy5faXNMZWZ0QnV0dG9uUHJlc3NlZChldmVudCwgdHJ1ZSkgfHwgdGhpcy5fZHJhd2luZ1N0cm9rZSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0aGlzLl9zdHJva2VCZWdpbih0aGlzLl9wb2ludGVyRXZlbnRUb1NpZ25hdHVyZUV2ZW50KGV2ZW50KSk7XG4gIH07XG5cbiAgcHJpdmF0ZSBfaGFuZGxlTW91c2VNb3ZlID0gKGV2ZW50OiBNb3VzZUV2ZW50KTogdm9pZCA9PiB7XG4gICAgaWYgKCF0aGlzLl9pc0xlZnRCdXR0b25QcmVzc2VkKGV2ZW50LCB0cnVlKSB8fCAhdGhpcy5fZHJhd2luZ1N0cm9rZSkge1xuICAgICAgLy8gU3RvcCB3aGVuIG5vdCBwcmVzc2luZyBwcmltYXJ5IGJ1dHRvbiBvciBwcmVzc2luZyBtdWx0aXBsZSBidXR0b25zXG4gICAgICB0aGlzLl9zdHJva2VFbmQodGhpcy5fcG9pbnRlckV2ZW50VG9TaWduYXR1cmVFdmVudChldmVudCksIGZhbHNlKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLl9zdHJva2VNb3ZlVXBkYXRlKHRoaXMuX3BvaW50ZXJFdmVudFRvU2lnbmF0dXJlRXZlbnQoZXZlbnQpKTtcbiAgfTtcblxuICBwcml2YXRlIF9oYW5kbGVNb3VzZVVwID0gKGV2ZW50OiBNb3VzZUV2ZW50KTogdm9pZCA9PiB7XG4gICAgaWYgKHRoaXMuX2lzTGVmdEJ1dHRvblByZXNzZWQoZXZlbnQpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5fc3Ryb2tlRW5kKHRoaXMuX3BvaW50ZXJFdmVudFRvU2lnbmF0dXJlRXZlbnQoZXZlbnQpKTtcbiAgfTtcblxuICBwcml2YXRlIF9oYW5kbGVUb3VjaFN0YXJ0ID0gKGV2ZW50OiBUb3VjaEV2ZW50KTogdm9pZCA9PiB7XG4gICAgaWYgKGV2ZW50LnRhcmdldFRvdWNoZXMubGVuZ3RoICE9PSAxIHx8IHRoaXMuX2RyYXdpbmdTdHJva2UpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBQcmV2ZW50IHNjcm9sbGluZy5cbiAgICBpZiAoZXZlbnQuY2FuY2VsYWJsZSkge1xuICAgICAgZXZlbnQucHJldmVudERlZmF1bHQoKTtcbiAgICB9XG5cbiAgICB0aGlzLl9zdHJva2VCZWdpbih0aGlzLl90b3VjaEV2ZW50VG9TaWduYXR1cmVFdmVudChldmVudCkpO1xuICB9O1xuXG4gIHByaXZhdGUgX2hhbmRsZVRvdWNoTW92ZSA9IChldmVudDogVG91Y2hFdmVudCk6IHZvaWQgPT4ge1xuICAgIGlmIChldmVudC50YXJnZXRUb3VjaGVzLmxlbmd0aCAhPT0gMSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIC8vIFByZXZlbnQgc2Nyb2xsaW5nLlxuICAgIGlmIChldmVudC5jYW5jZWxhYmxlKSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgIH1cblxuICAgIGlmICghdGhpcy5fZHJhd2luZ1N0cm9rZSkge1xuICAgICAgdGhpcy5fc3Ryb2tlRW5kKHRoaXMuX3RvdWNoRXZlbnRUb1NpZ25hdHVyZUV2ZW50KGV2ZW50KSwgZmFsc2UpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuX3N0cm9rZU1vdmVVcGRhdGUodGhpcy5fdG91Y2hFdmVudFRvU2lnbmF0dXJlRXZlbnQoZXZlbnQpKTtcbiAgfTtcblxuICBwcml2YXRlIF9oYW5kbGVUb3VjaEVuZCA9IChldmVudDogVG91Y2hFdmVudCk6IHZvaWQgPT4ge1xuICAgIGlmIChldmVudC50YXJnZXRUb3VjaGVzLmxlbmd0aCAhPT0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmIChldmVudC5jYW5jZWxhYmxlKSB7XG4gICAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgIH1cblxuICAgIHRoaXMuY2FudmFzLnJlbW92ZUV2ZW50TGlzdGVuZXIoJ3RvdWNobW92ZScsIHRoaXMuX2hhbmRsZVRvdWNoTW92ZSk7XG5cbiAgICB0aGlzLl9zdHJva2VFbmQodGhpcy5fdG91Y2hFdmVudFRvU2lnbmF0dXJlRXZlbnQoZXZlbnQpKTtcbiAgfTtcblxuICBwcml2YXRlIF9oYW5kbGVQb2ludGVyRG93biA9IChldmVudDogUG9pbnRlckV2ZW50KTogdm9pZCA9PiB7XG4gICAgaWYgKCFldmVudC5pc1ByaW1hcnkgfHwgIXRoaXMuX2lzTGVmdEJ1dHRvblByZXNzZWQoZXZlbnQpIHx8IHRoaXMuX2RyYXdpbmdTdHJva2UpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xuXG4gICAgdGhpcy5fc3Ryb2tlQmVnaW4odGhpcy5fcG9pbnRlckV2ZW50VG9TaWduYXR1cmVFdmVudChldmVudCkpO1xuICB9O1xuXG4gIHByaXZhdGUgX2hhbmRsZVBvaW50ZXJNb3ZlID0gKGV2ZW50OiBQb2ludGVyRXZlbnQpOiB2b2lkID0+IHtcbiAgICBpZiAoIWV2ZW50LmlzUHJpbWFyeSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBpZiAoIXRoaXMuX2lzTGVmdEJ1dHRvblByZXNzZWQoZXZlbnQsIHRydWUpIHx8ICF0aGlzLl9kcmF3aW5nU3Ryb2tlKSB7XG4gICAgICAvLyBTdG9wIHdoZW4gcHJpbWFyeSBidXR0b24gbm90IHByZXNzZWQgb3IgbXVsdGlwbGUgYnV0dG9ucyBwcmVzc2VkXG4gICAgICB0aGlzLl9zdHJva2VFbmQodGhpcy5fcG9pbnRlckV2ZW50VG9TaWduYXR1cmVFdmVudChldmVudCksIGZhbHNlKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgIHRoaXMuX3N0cm9rZU1vdmVVcGRhdGUodGhpcy5fcG9pbnRlckV2ZW50VG9TaWduYXR1cmVFdmVudChldmVudCkpO1xuICB9O1xuXG4gIHByaXZhdGUgX2hhbmRsZVBvaW50ZXJVcCA9IChldmVudDogUG9pbnRlckV2ZW50KTogdm9pZCA9PiB7XG4gICAgaWYgKCFldmVudC5pc1ByaW1hcnkgfHwgdGhpcy5faXNMZWZ0QnV0dG9uUHJlc3NlZChldmVudCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpO1xuICAgIHRoaXMuX3N0cm9rZUVuZCh0aGlzLl9wb2ludGVyRXZlbnRUb1NpZ25hdHVyZUV2ZW50KGV2ZW50KSk7XG4gIH07XG5cbiAgcHJpdmF0ZSBfZ2V0UG9pbnRHcm91cE9wdGlvbnMoZ3JvdXA/OiBQb2ludEdyb3VwKTogUG9pbnRHcm91cE9wdGlvbnMge1xuICAgIHJldHVybiB7XG4gICAgICBwZW5Db2xvcjogZ3JvdXAgJiYgJ3BlbkNvbG9yJyBpbiBncm91cCA/IGdyb3VwLnBlbkNvbG9yIDogdGhpcy5wZW5Db2xvcixcbiAgICAgIGRvdFNpemU6IGdyb3VwICYmICdkb3RTaXplJyBpbiBncm91cCA/IGdyb3VwLmRvdFNpemUgOiB0aGlzLmRvdFNpemUsXG4gICAgICBtaW5XaWR0aDogZ3JvdXAgJiYgJ21pbldpZHRoJyBpbiBncm91cCA/IGdyb3VwLm1pbldpZHRoIDogdGhpcy5taW5XaWR0aCxcbiAgICAgIG1heFdpZHRoOiBncm91cCAmJiAnbWF4V2lkdGgnIGluIGdyb3VwID8gZ3JvdXAubWF4V2lkdGggOiB0aGlzLm1heFdpZHRoLFxuICAgICAgdmVsb2NpdHlGaWx0ZXJXZWlnaHQ6XG4gICAgICAgIGdyb3VwICYmICd2ZWxvY2l0eUZpbHRlcldlaWdodCcgaW4gZ3JvdXBcbiAgICAgICAgICA/IGdyb3VwLnZlbG9jaXR5RmlsdGVyV2VpZ2h0XG4gICAgICAgICAgOiB0aGlzLnZlbG9jaXR5RmlsdGVyV2VpZ2h0LFxuICAgICAgY29tcG9zaXRlT3BlcmF0aW9uOlxuICAgICAgICBncm91cCAmJiAnY29tcG9zaXRlT3BlcmF0aW9uJyBpbiBncm91cFxuICAgICAgICAgID8gZ3JvdXAuY29tcG9zaXRlT3BlcmF0aW9uXG4gICAgICAgICAgOiB0aGlzLmNvbXBvc2l0ZU9wZXJhdGlvbixcbiAgICB9O1xuICB9XG5cbiAgLy8gUHJpdmF0ZSBtZXRob2RzXG4gIHByaXZhdGUgX3N0cm9rZUJlZ2luKGV2ZW50OiBTaWduYXR1cmVFdmVudCk6IHZvaWQge1xuICAgIGNvbnN0IGNhbmNlbGxlZCA9ICF0aGlzLmRpc3BhdGNoRXZlbnQoXG4gICAgICBuZXcgQ3VzdG9tRXZlbnQoJ2JlZ2luU3Ryb2tlJywgeyBkZXRhaWw6IGV2ZW50LCBjYW5jZWxhYmxlOiB0cnVlIH0pLFxuICAgICk7XG4gICAgaWYgKGNhbmNlbGxlZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHsgYWRkRXZlbnRMaXN0ZW5lciB9ID0gdGhpcy5fZ2V0TGlzdGVuZXJGdW5jdGlvbnMoKTtcbiAgICBzd2l0Y2ggKGV2ZW50LmV2ZW50LnR5cGUpIHtcbiAgICAgIGNhc2UgJ21vdXNlZG93bic6XG4gICAgICAgIGFkZEV2ZW50TGlzdGVuZXIoJ21vdXNlbW92ZScsIHRoaXMuX2hhbmRsZU1vdXNlTW92ZSk7XG4gICAgICAgIGFkZEV2ZW50TGlzdGVuZXIoJ21vdXNldXAnLCB0aGlzLl9oYW5kbGVNb3VzZVVwKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICd0b3VjaHN0YXJ0JzpcbiAgICAgICAgYWRkRXZlbnRMaXN0ZW5lcigndG91Y2htb3ZlJywgdGhpcy5faGFuZGxlVG91Y2hNb3ZlKTtcbiAgICAgICAgYWRkRXZlbnRMaXN0ZW5lcigndG91Y2hlbmQnLCB0aGlzLl9oYW5kbGVUb3VjaEVuZCk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAncG9pbnRlcmRvd24nOlxuICAgICAgICBhZGRFdmVudExpc3RlbmVyKCdwb2ludGVybW92ZScsIHRoaXMuX2hhbmRsZVBvaW50ZXJNb3ZlKTtcbiAgICAgICAgYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcnVwJywgdGhpcy5faGFuZGxlUG9pbnRlclVwKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBkZWZhdWx0OlxuICAgICAgLy8gZG8gbm90aGluZ1xuICAgIH1cblxuICAgIHRoaXMuX2RyYXdpbmdTdHJva2UgPSB0cnVlO1xuXG4gICAgY29uc3QgcG9pbnRHcm91cE9wdGlvbnMgPSB0aGlzLl9nZXRQb2ludEdyb3VwT3B0aW9ucygpO1xuXG4gICAgY29uc3QgbmV3UG9pbnRHcm91cDogUG9pbnRHcm91cCA9IHtcbiAgICAgIC4uLnBvaW50R3JvdXBPcHRpb25zLFxuICAgICAgcG9pbnRzOiBbXSxcbiAgICB9O1xuXG4gICAgdGhpcy5fZGF0YS5wdXNoKG5ld1BvaW50R3JvdXApO1xuICAgIHRoaXMuX3Jlc2V0KHBvaW50R3JvdXBPcHRpb25zKTtcbiAgICB0aGlzLl9zdHJva2VVcGRhdGUoZXZlbnQpO1xuICB9XG5cbiAgcHJpdmF0ZSBfc3Ryb2tlVXBkYXRlKGV2ZW50OiBTaWduYXR1cmVFdmVudCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5fZHJhd2luZ1N0cm9rZSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLl9kYXRhLmxlbmd0aCA9PT0gMCkge1xuICAgICAgLy8gVGhpcyBjYW4gaGFwcGVuIGlmIGNsZWFyKCkgd2FzIGNhbGxlZCB3aGlsZSBhIHNpZ25hdHVyZSBpcyBzdGlsbCBpbiBwcm9ncmVzcyxcbiAgICAgIC8vIG9yIGlmIHRoZXJlIGlzIGEgcmFjZSBjb25kaXRpb24gYmV0d2VlbiBzdGFydC91cGRhdGUgZXZlbnRzLlxuICAgICAgdGhpcy5fc3Ryb2tlQmVnaW4oZXZlbnQpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuZGlzcGF0Y2hFdmVudChcbiAgICAgIG5ldyBDdXN0b21FdmVudCgnYmVmb3JlVXBkYXRlU3Ryb2tlJywgeyBkZXRhaWw6IGV2ZW50IH0pLFxuICAgICk7XG5cbiAgICBjb25zdCBwb2ludCA9IHRoaXMuX2NyZWF0ZVBvaW50KGV2ZW50LngsIGV2ZW50LnksIGV2ZW50LnByZXNzdXJlKTtcbiAgICBjb25zdCBsYXN0UG9pbnRHcm91cCA9IHRoaXMuX2RhdGFbdGhpcy5fZGF0YS5sZW5ndGggLSAxXTtcbiAgICBjb25zdCBsYXN0UG9pbnRzID0gbGFzdFBvaW50R3JvdXAucG9pbnRzO1xuICAgIGNvbnN0IGxhc3RQb2ludCA9XG4gICAgICBsYXN0UG9pbnRzLmxlbmd0aCA+IDAgJiYgbGFzdFBvaW50c1tsYXN0UG9pbnRzLmxlbmd0aCAtIDFdO1xuICAgIGNvbnN0IGlzTGFzdFBvaW50VG9vQ2xvc2UgPSBsYXN0UG9pbnRcbiAgICAgID8gcG9pbnQuZGlzdGFuY2VUbyhsYXN0UG9pbnQpIDw9IHRoaXMubWluRGlzdGFuY2VcbiAgICAgIDogZmFsc2U7XG4gICAgY29uc3QgcG9pbnRHcm91cE9wdGlvbnMgPSB0aGlzLl9nZXRQb2ludEdyb3VwT3B0aW9ucyhsYXN0UG9pbnRHcm91cCk7XG5cbiAgICAvLyBTa2lwIHRoaXMgcG9pbnQgaWYgaXQncyB0b28gY2xvc2UgdG8gdGhlIHByZXZpb3VzIG9uZVxuICAgIGlmICghbGFzdFBvaW50IHx8ICEobGFzdFBvaW50ICYmIGlzTGFzdFBvaW50VG9vQ2xvc2UpKSB7XG4gICAgICBjb25zdCBjdXJ2ZSA9IHRoaXMuX2FkZFBvaW50KHBvaW50LCBwb2ludEdyb3VwT3B0aW9ucyk7XG5cbiAgICAgIGlmICghbGFzdFBvaW50KSB7XG4gICAgICAgIHRoaXMuX2RyYXdEb3QocG9pbnQsIHBvaW50R3JvdXBPcHRpb25zKTtcbiAgICAgIH0gZWxzZSBpZiAoY3VydmUpIHtcbiAgICAgICAgdGhpcy5fZHJhd0N1cnZlKGN1cnZlLCBwb2ludEdyb3VwT3B0aW9ucyk7XG4gICAgICB9XG5cbiAgICAgIGxhc3RQb2ludHMucHVzaCh7XG4gICAgICAgIHRpbWU6IHBvaW50LnRpbWUsXG4gICAgICAgIHg6IHBvaW50LngsXG4gICAgICAgIHk6IHBvaW50LnksXG4gICAgICAgIHByZXNzdXJlOiBwb2ludC5wcmVzc3VyZSxcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHRoaXMuZGlzcGF0Y2hFdmVudChuZXcgQ3VzdG9tRXZlbnQoJ2FmdGVyVXBkYXRlU3Ryb2tlJywgeyBkZXRhaWw6IGV2ZW50IH0pKTtcbiAgfVxuXG4gIHByaXZhdGUgX3N0cm9rZUVuZChldmVudDogU2lnbmF0dXJlRXZlbnQsIHNob3VsZFVwZGF0ZSA9IHRydWUpOiB2b2lkIHtcbiAgICB0aGlzLl9yZW1vdmVNb3ZlVXBFdmVudExpc3RlbmVycygpO1xuXG4gICAgaWYgKCF0aGlzLl9kcmF3aW5nU3Ryb2tlKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHNob3VsZFVwZGF0ZSkge1xuICAgICAgdGhpcy5fc3Ryb2tlVXBkYXRlKGV2ZW50KTtcbiAgICB9XG5cbiAgICB0aGlzLl9kcmF3aW5nU3Ryb2tlID0gZmFsc2U7XG4gICAgdGhpcy5kaXNwYXRjaEV2ZW50KG5ldyBDdXN0b21FdmVudCgnZW5kU3Ryb2tlJywgeyBkZXRhaWw6IGV2ZW50IH0pKTtcbiAgfVxuXG4gIHByaXZhdGUgX2hhbmRsZVBvaW50ZXJFdmVudHMoKTogdm9pZCB7XG4gICAgdGhpcy5fZHJhd2luZ1N0cm9rZSA9IGZhbHNlO1xuXG4gICAgdGhpcy5jYW52YXMuYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcmRvd24nLCB0aGlzLl9oYW5kbGVQb2ludGVyRG93bik7XG4gIH1cblxuICBwcml2YXRlIF9oYW5kbGVNb3VzZUV2ZW50cygpOiB2b2lkIHtcbiAgICB0aGlzLl9kcmF3aW5nU3Ryb2tlID0gZmFsc2U7XG5cbiAgICB0aGlzLmNhbnZhcy5hZGRFdmVudExpc3RlbmVyKCdtb3VzZWRvd24nLCB0aGlzLl9oYW5kbGVNb3VzZURvd24pO1xuICB9XG5cbiAgcHJpdmF0ZSBfaGFuZGxlVG91Y2hFdmVudHMoKTogdm9pZCB7XG4gICAgdGhpcy5jYW52YXMuYWRkRXZlbnRMaXN0ZW5lcigndG91Y2hzdGFydCcsIHRoaXMuX2hhbmRsZVRvdWNoU3RhcnQpO1xuICB9XG5cbiAgLy8gQ2FsbGVkIHdoZW4gYSBuZXcgbGluZSBpcyBzdGFydGVkXG4gIHByaXZhdGUgX3Jlc2V0KG9wdGlvbnM6IFBvaW50R3JvdXBPcHRpb25zKTogdm9pZCB7XG4gICAgdGhpcy5fbGFzdFBvaW50cyA9IFtdO1xuICAgIHRoaXMuX2xhc3RWZWxvY2l0eSA9IDA7XG4gICAgdGhpcy5fbGFzdFdpZHRoID0gKG9wdGlvbnMubWluV2lkdGggKyBvcHRpb25zLm1heFdpZHRoKSAvIDI7XG4gICAgdGhpcy5fY3R4LmZpbGxTdHlsZSA9IG9wdGlvbnMucGVuQ29sb3I7XG4gICAgdGhpcy5fY3R4Lmdsb2JhbENvbXBvc2l0ZU9wZXJhdGlvbiA9IG9wdGlvbnMuY29tcG9zaXRlT3BlcmF0aW9uO1xuICB9XG5cbiAgcHJpdmF0ZSBfY3JlYXRlUG9pbnQoeDogbnVtYmVyLCB5OiBudW1iZXIsIHByZXNzdXJlOiBudW1iZXIpOiBQb2ludCB7XG4gICAgY29uc3QgcmVjdCA9IHRoaXMuY2FudmFzLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuXG4gICAgcmV0dXJuIG5ldyBQb2ludChcbiAgICAgIHggLSByZWN0LmxlZnQsXG4gICAgICB5IC0gcmVjdC50b3AsXG4gICAgICBwcmVzc3VyZSxcbiAgICAgIG5ldyBEYXRlKCkuZ2V0VGltZSgpLFxuICAgICk7XG4gIH1cblxuICAvLyBBZGQgcG9pbnQgdG8gX2xhc3RQb2ludHMgYXJyYXkgYW5kIGdlbmVyYXRlIGEgbmV3IGN1cnZlIGlmIHRoZXJlIGFyZSBlbm91Z2ggcG9pbnRzIChpLmUuIDMpXG4gIHByaXZhdGUgX2FkZFBvaW50KHBvaW50OiBQb2ludCwgb3B0aW9uczogUG9pbnRHcm91cE9wdGlvbnMpOiBCZXppZXIgfCBudWxsIHtcbiAgICBjb25zdCB7IF9sYXN0UG9pbnRzIH0gPSB0aGlzO1xuXG4gICAgX2xhc3RQb2ludHMucHVzaChwb2ludCk7XG5cbiAgICBpZiAoX2xhc3RQb2ludHMubGVuZ3RoID4gMikge1xuICAgICAgLy8gVG8gcmVkdWNlIHRoZSBpbml0aWFsIGxhZyBtYWtlIGl0IHdvcmsgd2l0aCAzIHBvaW50c1xuICAgICAgLy8gYnkgY29weWluZyB0aGUgZmlyc3QgcG9pbnQgdG8gdGhlIGJlZ2lubmluZy5cbiAgICAgIGlmIChfbGFzdFBvaW50cy5sZW5ndGggPT09IDMpIHtcbiAgICAgICAgX2xhc3RQb2ludHMudW5zaGlmdChfbGFzdFBvaW50c1swXSk7XG4gICAgICB9XG5cbiAgICAgIC8vIF9wb2ludHMgYXJyYXkgd2lsbCBhbHdheXMgaGF2ZSA0IHBvaW50cyBoZXJlLlxuICAgICAgY29uc3Qgd2lkdGhzID0gdGhpcy5fY2FsY3VsYXRlQ3VydmVXaWR0aHMoXG4gICAgICAgIF9sYXN0UG9pbnRzWzFdLFxuICAgICAgICBfbGFzdFBvaW50c1syXSxcbiAgICAgICAgb3B0aW9ucyxcbiAgICAgICk7XG4gICAgICBjb25zdCBjdXJ2ZSA9IEJlemllci5mcm9tUG9pbnRzKF9sYXN0UG9pbnRzLCB3aWR0aHMpO1xuXG4gICAgICAvLyBSZW1vdmUgdGhlIGZpcnN0IGVsZW1lbnQgZnJvbSB0aGUgbGlzdCwgc28gdGhhdCB0aGVyZSBhcmUgbm8gbW9yZSB0aGFuIDQgcG9pbnRzIGF0IGFueSB0aW1lLlxuICAgICAgX2xhc3RQb2ludHMuc2hpZnQoKTtcblxuICAgICAgcmV0dXJuIGN1cnZlO1xuICAgIH1cblxuICAgIHJldHVybiBudWxsO1xuICB9XG5cbiAgcHJpdmF0ZSBfY2FsY3VsYXRlQ3VydmVXaWR0aHMoXG4gICAgc3RhcnRQb2ludDogUG9pbnQsXG4gICAgZW5kUG9pbnQ6IFBvaW50LFxuICAgIG9wdGlvbnM6IFBvaW50R3JvdXBPcHRpb25zLFxuICApOiB7IHN0YXJ0OiBudW1iZXI7IGVuZDogbnVtYmVyIH0ge1xuICAgIGNvbnN0IHZlbG9jaXR5ID1cbiAgICAgIG9wdGlvbnMudmVsb2NpdHlGaWx0ZXJXZWlnaHQgKiBlbmRQb2ludC52ZWxvY2l0eUZyb20oc3RhcnRQb2ludCkgK1xuICAgICAgKDEgLSBvcHRpb25zLnZlbG9jaXR5RmlsdGVyV2VpZ2h0KSAqIHRoaXMuX2xhc3RWZWxvY2l0eTtcblxuICAgIGNvbnN0IG5ld1dpZHRoID0gdGhpcy5fc3Ryb2tlV2lkdGgodmVsb2NpdHksIG9wdGlvbnMpO1xuXG4gICAgY29uc3Qgd2lkdGhzID0ge1xuICAgICAgZW5kOiBuZXdXaWR0aCxcbiAgICAgIHN0YXJ0OiB0aGlzLl9sYXN0V2lkdGgsXG4gICAgfTtcblxuICAgIHRoaXMuX2xhc3RWZWxvY2l0eSA9IHZlbG9jaXR5O1xuICAgIHRoaXMuX2xhc3RXaWR0aCA9IG5ld1dpZHRoO1xuXG4gICAgcmV0dXJuIHdpZHRocztcbiAgfVxuXG4gIHByaXZhdGUgX3N0cm9rZVdpZHRoKHZlbG9jaXR5OiBudW1iZXIsIG9wdGlvbnM6IFBvaW50R3JvdXBPcHRpb25zKTogbnVtYmVyIHtcbiAgICByZXR1cm4gTWF0aC5tYXgob3B0aW9ucy5tYXhXaWR0aCAvICh2ZWxvY2l0eSArIDEpLCBvcHRpb25zLm1pbldpZHRoKTtcbiAgfVxuXG4gIHByaXZhdGUgX2RyYXdDdXJ2ZVNlZ21lbnQoeDogbnVtYmVyLCB5OiBudW1iZXIsIHdpZHRoOiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBjdHggPSB0aGlzLl9jdHg7XG5cbiAgICBjdHgubW92ZVRvKHgsIHkpO1xuICAgIGN0eC5hcmMoeCwgeSwgd2lkdGgsIDAsIDIgKiBNYXRoLlBJLCBmYWxzZSk7XG4gICAgdGhpcy5faXNFbXB0eSA9IGZhbHNlO1xuICB9XG5cbiAgcHJpdmF0ZSBfZHJhd0N1cnZlKGN1cnZlOiBCZXppZXIsIG9wdGlvbnM6IFBvaW50R3JvdXBPcHRpb25zKTogdm9pZCB7XG4gICAgY29uc3QgY3R4ID0gdGhpcy5fY3R4O1xuICAgIGNvbnN0IHdpZHRoRGVsdGEgPSBjdXJ2ZS5lbmRXaWR0aCAtIGN1cnZlLnN0YXJ0V2lkdGg7XG4gICAgLy8gJzInIGlzIGp1c3QgYW4gYXJiaXRyYXJ5IG51bWJlciBoZXJlLiBJZiBvbmx5IGxlbmd0aCBpcyB1c2VkLCB0aGVuXG4gICAgLy8gdGhlcmUgYXJlIGdhcHMgYmV0d2VlbiBjdXJ2ZSBzZWdtZW50cyA6L1xuICAgIGNvbnN0IGRyYXdTdGVwcyA9IE1hdGguY2VpbChjdXJ2ZS5sZW5ndGgoKSkgKiAyO1xuXG4gICAgY3R4LmJlZ2luUGF0aCgpO1xuICAgIGN0eC5maWxsU3R5bGUgPSBvcHRpb25zLnBlbkNvbG9yO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBkcmF3U3RlcHM7IGkgKz0gMSkge1xuICAgICAgLy8gQ2FsY3VsYXRlIHRoZSBCZXppZXIgKHgsIHkpIGNvb3JkaW5hdGUgZm9yIHRoaXMgc3RlcC5cbiAgICAgIGNvbnN0IHQgPSBpIC8gZHJhd1N0ZXBzO1xuICAgICAgY29uc3QgdHQgPSB0ICogdDtcbiAgICAgIGNvbnN0IHR0dCA9IHR0ICogdDtcbiAgICAgIGNvbnN0IHUgPSAxIC0gdDtcbiAgICAgIGNvbnN0IHV1ID0gdSAqIHU7XG4gICAgICBjb25zdCB1dXUgPSB1dSAqIHU7XG5cbiAgICAgIGxldCB4ID0gdXV1ICogY3VydmUuc3RhcnRQb2ludC54O1xuICAgICAgeCArPSAzICogdXUgKiB0ICogY3VydmUuY29udHJvbDEueDtcbiAgICAgIHggKz0gMyAqIHUgKiB0dCAqIGN1cnZlLmNvbnRyb2wyLng7XG4gICAgICB4ICs9IHR0dCAqIGN1cnZlLmVuZFBvaW50Lng7XG5cbiAgICAgIGxldCB5ID0gdXV1ICogY3VydmUuc3RhcnRQb2ludC55O1xuICAgICAgeSArPSAzICogdXUgKiB0ICogY3VydmUuY29udHJvbDEueTtcbiAgICAgIHkgKz0gMyAqIHUgKiB0dCAqIGN1cnZlLmNvbnRyb2wyLnk7XG4gICAgICB5ICs9IHR0dCAqIGN1cnZlLmVuZFBvaW50Lnk7XG5cbiAgICAgIGNvbnN0IHdpZHRoID0gTWF0aC5taW4oXG4gICAgICAgIGN1cnZlLnN0YXJ0V2lkdGggKyB0dHQgKiB3aWR0aERlbHRhLFxuICAgICAgICBvcHRpb25zLm1heFdpZHRoLFxuICAgICAgKTtcbiAgICAgIHRoaXMuX2RyYXdDdXJ2ZVNlZ21lbnQoeCwgeSwgd2lkdGgpO1xuICAgIH1cblxuICAgIGN0eC5jbG9zZVBhdGgoKTtcbiAgICBjdHguZmlsbCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBfZHJhd0RvdChwb2ludDogQmFzaWNQb2ludCwgb3B0aW9uczogUG9pbnRHcm91cE9wdGlvbnMpOiB2b2lkIHtcbiAgICBjb25zdCBjdHggPSB0aGlzLl9jdHg7XG4gICAgY29uc3Qgd2lkdGggPVxuICAgICAgb3B0aW9ucy5kb3RTaXplID4gMFxuICAgICAgICA/IG9wdGlvbnMuZG90U2l6ZVxuICAgICAgICA6IChvcHRpb25zLm1pbldpZHRoICsgb3B0aW9ucy5tYXhXaWR0aCkgLyAyO1xuXG4gICAgY3R4LmJlZ2luUGF0aCgpO1xuICAgIHRoaXMuX2RyYXdDdXJ2ZVNlZ21lbnQocG9pbnQueCwgcG9pbnQueSwgd2lkdGgpO1xuICAgIGN0eC5jbG9zZVBhdGgoKTtcbiAgICBjdHguZmlsbFN0eWxlID0gb3B0aW9ucy5wZW5Db2xvcjtcbiAgICBjdHguZmlsbCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBfZnJvbURhdGEoXG4gICAgcG9pbnRHcm91cHM6IFBvaW50R3JvdXBbXSxcbiAgICBkcmF3Q3VydmU6IFNpZ25hdHVyZVBhZFsnX2RyYXdDdXJ2ZSddLFxuICAgIGRyYXdEb3Q6IFNpZ25hdHVyZVBhZFsnX2RyYXdEb3QnXSxcbiAgKTogdm9pZCB7XG4gICAgZm9yIChjb25zdCBncm91cCBvZiBwb2ludEdyb3Vwcykge1xuICAgICAgY29uc3QgeyBwb2ludHMgfSA9IGdyb3VwO1xuICAgICAgY29uc3QgcG9pbnRHcm91cE9wdGlvbnMgPSB0aGlzLl9nZXRQb2ludEdyb3VwT3B0aW9ucyhncm91cCk7XG5cbiAgICAgIGlmIChwb2ludHMubGVuZ3RoID4gMSkge1xuICAgICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHBvaW50cy5sZW5ndGg7IGogKz0gMSkge1xuICAgICAgICAgIGNvbnN0IGJhc2ljUG9pbnQgPSBwb2ludHNbal07XG4gICAgICAgICAgY29uc3QgcG9pbnQgPSBuZXcgUG9pbnQoXG4gICAgICAgICAgICBiYXNpY1BvaW50LngsXG4gICAgICAgICAgICBiYXNpY1BvaW50LnksXG4gICAgICAgICAgICBiYXNpY1BvaW50LnByZXNzdXJlLFxuICAgICAgICAgICAgYmFzaWNQb2ludC50aW1lLFxuICAgICAgICAgICk7XG5cbiAgICAgICAgICBpZiAoaiA9PT0gMCkge1xuICAgICAgICAgICAgdGhpcy5fcmVzZXQocG9pbnRHcm91cE9wdGlvbnMpO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGNvbnN0IGN1cnZlID0gdGhpcy5fYWRkUG9pbnQocG9pbnQsIHBvaW50R3JvdXBPcHRpb25zKTtcblxuICAgICAgICAgIGlmIChjdXJ2ZSkge1xuICAgICAgICAgICAgZHJhd0N1cnZlKGN1cnZlLCBwb2ludEdyb3VwT3B0aW9ucyk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLl9yZXNldChwb2ludEdyb3VwT3B0aW9ucyk7XG5cbiAgICAgICAgZHJhd0RvdChwb2ludHNbMF0sIHBvaW50R3JvdXBPcHRpb25zKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwdWJsaWMgdG9TVkcoeyBpbmNsdWRlQmFja2dyb3VuZENvbG9yID0gZmFsc2UgfTogVG9TVkdPcHRpb25zID0ge30pOiBzdHJpbmcge1xuICAgIGNvbnN0IHBvaW50R3JvdXBzID0gdGhpcy5fZGF0YTtcbiAgICBjb25zdCByYXRpbyA9IE1hdGgubWF4KHdpbmRvdy5kZXZpY2VQaXhlbFJhdGlvIHx8IDEsIDEpO1xuICAgIGNvbnN0IG1pblggPSAwO1xuICAgIGNvbnN0IG1pblkgPSAwO1xuICAgIGNvbnN0IG1heFggPSB0aGlzLmNhbnZhcy53aWR0aCAvIHJhdGlvO1xuICAgIGNvbnN0IG1heFkgPSB0aGlzLmNhbnZhcy5oZWlnaHQgLyByYXRpbztcbiAgICBjb25zdCBzdmcgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50TlMoJ2h0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnJywgJ3N2ZycpO1xuXG4gICAgc3ZnLnNldEF0dHJpYnV0ZSgneG1sbnMnLCAnaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnKTtcbiAgICBzdmcuc2V0QXR0cmlidXRlKCd4bWxuczp4bGluaycsICdodHRwOi8vd3d3LnczLm9yZy8xOTk5L3hsaW5rJyk7XG4gICAgc3ZnLnNldEF0dHJpYnV0ZSgndmlld0JveCcsIGAke21pblh9ICR7bWluWX0gJHttYXhYfSAke21heFl9YCk7XG4gICAgc3ZnLnNldEF0dHJpYnV0ZSgnd2lkdGgnLCBtYXhYLnRvU3RyaW5nKCkpO1xuICAgIHN2Zy5zZXRBdHRyaWJ1dGUoJ2hlaWdodCcsIG1heFkudG9TdHJpbmcoKSk7XG5cbiAgICBpZiAoaW5jbHVkZUJhY2tncm91bmRDb2xvciAmJiB0aGlzLmJhY2tncm91bmRDb2xvcikge1xuICAgICAgY29uc3QgcmVjdCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3JlY3QnKTtcbiAgICAgIHJlY3Quc2V0QXR0cmlidXRlKCd3aWR0aCcsICcxMDAlJyk7XG4gICAgICByZWN0LnNldEF0dHJpYnV0ZSgnaGVpZ2h0JywgJzEwMCUnKTtcbiAgICAgIHJlY3Quc2V0QXR0cmlidXRlKCdmaWxsJywgdGhpcy5iYWNrZ3JvdW5kQ29sb3IpO1xuXG4gICAgICBzdmcuYXBwZW5kQ2hpbGQocmVjdCk7XG4gICAgfVxuXG4gICAgdGhpcy5fZnJvbURhdGEoXG4gICAgICBwb2ludEdyb3VwcyxcblxuICAgICAgKGN1cnZlLCB7IHBlbkNvbG9yIH0pID0+IHtcbiAgICAgICAgY29uc3QgcGF0aCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3BhdGgnKTtcblxuICAgICAgICAvLyBOZWVkIHRvIGNoZWNrIGN1cnZlIGZvciBOYU4gdmFsdWVzLCB0aGVzZSBwb3AgdXAgd2hlbiBkcmF3aW5nXG4gICAgICAgIC8vIGxpbmVzIG9uIHRoZSBjYW52YXMgdGhhdCBhcmUgbm90IGNvbnRpbnVvdXMuIEUuZy4gU2hhcnAgY29ybmVyc1xuICAgICAgICAvLyBvciBzdG9wcGluZyBtaWQtc3Ryb2tlIGFuZCB0aGFuIGNvbnRpbnVpbmcgd2l0aG91dCBsaWZ0aW5nIG1vdXNlLlxuICAgICAgICBpZiAoXG4gICAgICAgICAgIWlzTmFOKGN1cnZlLmNvbnRyb2wxLngpICYmXG4gICAgICAgICAgIWlzTmFOKGN1cnZlLmNvbnRyb2wxLnkpICYmXG4gICAgICAgICAgIWlzTmFOKGN1cnZlLmNvbnRyb2wyLngpICYmXG4gICAgICAgICAgIWlzTmFOKGN1cnZlLmNvbnRyb2wyLnkpXG4gICAgICAgICkge1xuICAgICAgICAgIGNvbnN0IGF0dHIgPVxuICAgICAgICAgICAgYE0gJHtjdXJ2ZS5zdGFydFBvaW50LngudG9GaXhlZCgzKX0sJHtjdXJ2ZS5zdGFydFBvaW50LnkudG9GaXhlZChcbiAgICAgICAgICAgICAgMyxcbiAgICAgICAgICAgICl9IGAgK1xuICAgICAgICAgICAgYEMgJHtjdXJ2ZS5jb250cm9sMS54LnRvRml4ZWQoMyl9LCR7Y3VydmUuY29udHJvbDEueS50b0ZpeGVkKDMpfSBgICtcbiAgICAgICAgICAgIGAke2N1cnZlLmNvbnRyb2wyLngudG9GaXhlZCgzKX0sJHtjdXJ2ZS5jb250cm9sMi55LnRvRml4ZWQoMyl9IGAgK1xuICAgICAgICAgICAgYCR7Y3VydmUuZW5kUG9pbnQueC50b0ZpeGVkKDMpfSwke2N1cnZlLmVuZFBvaW50LnkudG9GaXhlZCgzKX1gO1xuICAgICAgICAgIHBhdGguc2V0QXR0cmlidXRlKCdkJywgYXR0cik7XG4gICAgICAgICAgcGF0aC5zZXRBdHRyaWJ1dGUoJ3N0cm9rZS13aWR0aCcsIChjdXJ2ZS5lbmRXaWR0aCAqIDIuMjUpLnRvRml4ZWQoMykpO1xuICAgICAgICAgIHBhdGguc2V0QXR0cmlidXRlKCdzdHJva2UnLCBwZW5Db2xvcik7XG4gICAgICAgICAgcGF0aC5zZXRBdHRyaWJ1dGUoJ2ZpbGwnLCAnbm9uZScpO1xuICAgICAgICAgIHBhdGguc2V0QXR0cmlidXRlKCdzdHJva2UtbGluZWNhcCcsICdyb3VuZCcpO1xuXG4gICAgICAgICAgc3ZnLmFwcGVuZENoaWxkKHBhdGgpO1xuICAgICAgICB9XG4gICAgICB9LFxuXG4gICAgICAocG9pbnQsIHsgcGVuQ29sb3IsIGRvdFNpemUsIG1pbldpZHRoLCBtYXhXaWR0aCB9KSA9PiB7XG4gICAgICAgIGNvbnN0IGNpcmNsZSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2NpcmNsZScpO1xuICAgICAgICBjb25zdCBzaXplID0gZG90U2l6ZSA+IDAgPyBkb3RTaXplIDogKG1pbldpZHRoICsgbWF4V2lkdGgpIC8gMjtcbiAgICAgICAgY2lyY2xlLnNldEF0dHJpYnV0ZSgncicsIHNpemUudG9TdHJpbmcoKSk7XG4gICAgICAgIGNpcmNsZS5zZXRBdHRyaWJ1dGUoJ2N4JywgcG9pbnQueC50b1N0cmluZygpKTtcbiAgICAgICAgY2lyY2xlLnNldEF0dHJpYnV0ZSgnY3knLCBwb2ludC55LnRvU3RyaW5nKCkpO1xuICAgICAgICBjaXJjbGUuc2V0QXR0cmlidXRlKCdmaWxsJywgcGVuQ29sb3IpO1xuXG4gICAgICAgIHN2Zy5hcHBlbmRDaGlsZChjaXJjbGUpO1xuICAgICAgfSxcbiAgICApO1xuXG4gICAgcmV0dXJuIHN2Zy5vdXRlckhUTUw7XG4gIH1cbn1cbiIsICJpbXBvcnQgU2lnbmF0dXJlUGFkIGZyb20gXCJzaWduYXR1cmVfcGFkXCI7XG5cbmV4cG9ydCBkZWZhdWx0IGZ1bmN0aW9uIHNpZ25hdHVyZVBhZEZvcm1Db21wb25lbnQoe1xuICAgIGJhY2tncm91bmRDb2xvcixcbiAgICBiYWNrZ3JvdW5kQ29sb3JPbkRhcmssXG4gICAgY29uZmlybWFibGUsXG4gICAgZGlzYWJsZWQsXG4gICAgZG90U2l6ZSxcbiAgICBleHBvcnRCYWNrZ3JvdW5kQ29sb3IsXG4gICAgZXhwb3J0UGVuQ29sb3IsXG4gICAgZmlsZW5hbWUsXG4gICAgbWF4V2lkdGgsXG4gICAgbWluRGlzdGFuY2UsXG4gICAgbWluV2lkdGgsXG4gICAgcGVuQ29sb3IsXG4gICAgcGVuQ29sb3JPbkRhcmssXG4gICAgc3RhdGUsXG4gICAgdGhyb3R0bGUsXG4gICAgdmVsb2NpdHlGaWx0ZXJXZWlnaHQsXG59KSB7XG4gICAgcmV0dXJuIHtcbiAgICAgICAgc3RhdGUsXG4gICAgICAgIHByZXZpb3VzU3RhdGU6IHN0YXRlLFxuICAgICAgICBkaXJ0eTogZmFsc2UsXG4gICAgICAgIGNvbmZpcm1lZDogZmFsc2UsXG5cbiAgICAgICAgLyoqIEB0eXBlIHtTaWduYXR1cmVQYWR9ICovXG4gICAgICAgIHNpZ25hdHVyZVBhZDogbnVsbCxcblxuICAgICAgICBpbml0U2lnbmF0dXJlUGFkKCkge1xuICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQgPSBuZXcgU2lnbmF0dXJlUGFkKHRoaXMuJHJlZnMuY2FudmFzLCB7XG4gICAgICAgICAgICAgICAgYmFja2dyb3VuZENvbG9yLFxuICAgICAgICAgICAgICAgIGRvdFNpemUsXG4gICAgICAgICAgICAgICAgbWF4V2lkdGgsXG4gICAgICAgICAgICAgICAgbWluRGlzdGFuY2UsXG4gICAgICAgICAgICAgICAgbWluV2lkdGgsXG4gICAgICAgICAgICAgICAgcGVuQ29sb3IsXG4gICAgICAgICAgICAgICAgdGhyb3R0bGUsXG4gICAgICAgICAgICAgICAgdmVsb2NpdHlGaWx0ZXJXZWlnaHQsXG4gICAgICAgICAgICB9KVxuXG4gICAgICAgICAgICB0aGlzLiRyZWZzLmNsZWFyICYmIHRoaXMuJHJlZnMuY2xlYXIuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoZSkgPT4ge1xuICAgICAgICAgICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgICAgICAgICB0aGlzLmNsZWFyKCk7XG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgdGhpcy4kcmVmcy51bmRvICYmIHRoaXMuJHJlZnMudW5kby5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIChlKSA9PiB7XG4gICAgICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgICAgIHRoaXMudW5kbygpO1xuICAgICAgICAgICAgfSk7XG5cbiAgICAgICAgICAgIGlmIChkaXNhYmxlZCkge1xuICAgICAgICAgICAgICAgIHRoaXMuc2lnbmF0dXJlUGFkLm9mZigpXG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIHRoaXMud2F0Y2hTdGF0ZSgpO1xuICAgICAgICAgICAgdGhpcy53YXRjaFJlc2l6ZSgpO1xuICAgICAgICAgICAgdGhpcy53YXRjaFRoZW1lKCk7XG5cbiAgICAgICAgICAgIGlmIChzdGF0ZS5pbml0aWFsVmFsdWUpIHtcbiAgICAgICAgICAgICAgICB0aGlzLnNpZ25hdHVyZVBhZC5mcm9tRGF0YVVSTChzdGF0ZS5pbml0aWFsVmFsdWUpO1xuXG4gICAgICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQuYWRkRXZlbnRMaXN0ZW5lcihcImJlZ2luU3Ryb2tlXCIsICgpID0+IHtcbiAgICAgICAgICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQuY2xlYXIoKTtcbiAgICAgICAgICAgICAgICB9LCB7IG9uY2U6IHRydWUgfSk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0sXG5cbiAgICAgICAgY2xlYXIoKSB7XG4gICAgICAgICAgICB0aGlzLnNpZ25hdHVyZVBhZC5jbGVhcigpO1xuICAgICAgICAgICAgdGhpcy5zdGF0ZSA9IG51bGw7XG4gICAgICAgICAgICB0aGlzLmNvbmZpcm1lZCA9IGZhbHNlO1xuICAgICAgICAgICAgdGhpcy5kaXJ0eSA9IGZhbHNlO1xuICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQub24oKTtcbiAgICAgICAgfSxcblxuICAgICAgICB1bmRvKCkge1xuICAgICAgICAgICAgY29uc3QgZGF0YSA9IHRoaXMuc2lnbmF0dXJlUGFkLnRvRGF0YSgpO1xuICAgICAgICAgICAgaWYgKGRhdGEubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgZGF0YS5wb3AoKTtcbiAgICAgICAgICAgICAgICB0aGlzLnNpZ25hdHVyZVBhZC5mcm9tRGF0YShkYXRhKTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgaWYgKCFkYXRhLmxlbmd0aCkge1xuICAgICAgICAgICAgICAgIHRoaXMuc3RhdGUgPSBudWxsO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICB0aGlzLmNvbmZpcm1lZCA9IGZhbHNlO1xuICAgICAgICAgICAgdGhpcy5kaXJ0eSA9IGRhdGEubGVuZ3RoID4gMDtcbiAgICAgICAgICAgIHRoaXMuc2lnbmF0dXJlUGFkLm9uKCk7XG4gICAgICAgIH0sXG5cbiAgICAgICAgZG9uZSgpIHtcbiAgICAgICAgICAgIGNvbnN0IHsgZGF0YTogZXhwb3J0ZWREYXRhLCBjYW52YXNCYWNrZ3JvdW5kQ29sb3IsIGNhbnZhc1BlbkNvbG9yIH0gPSB0aGlzLnByZXBhcmVUb0V4cG9ydCgpXG4gICAgICAgICAgICB0aGlzLnNpZ25hdHVyZVBhZC5mcm9tRGF0YShleHBvcnRlZERhdGEpXG5cbiAgICAgICAgICAgIHRoaXMucHJldmlvdXNTdGF0ZSA9IHRoaXMuc3RhdGU7XG4gICAgICAgICAgICB0aGlzLnN0YXRlID0gdGhpcy5zaWduYXR1cmVQYWQudG9EYXRhVVJMKCk7XG5cbiAgICAgICAgICAgIGlmIChjb25maXJtYWJsZSkge1xuICAgICAgICAgICAgICAgIHRoaXMuY29uZmlybWVkID0gdHJ1ZTtcbiAgICAgICAgICAgICAgICB0aGlzLnNpZ25hdHVyZVBhZC5vZmYoKTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgY29uc3QgeyBkYXRhOiByZXN0b3JlZERhdGEgfSA9IHRoaXMucmVzdG9yZUZyb21FeHBvcnQoZXhwb3J0ZWREYXRhLCBjYW52YXNCYWNrZ3JvdW5kQ29sb3IsIGNhbnZhc1BlbkNvbG9yKVxuICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQuZnJvbURhdGEocmVzdG9yZWREYXRhKVxuICAgICAgICB9LFxuXG4gICAgICAgIGRvd25sb2FkQXModHlwZSwgZXh0ZW5zaW9uKSB7XG4gICAgICAgICAgICBjb25zdCB7IGRhdGE6IGV4cG9ydGVkRGF0YSwgY2FudmFzQmFja2dyb3VuZENvbG9yLCBjYW52YXNQZW5Db2xvciB9ID0gdGhpcy5wcmVwYXJlVG9FeHBvcnQoKVxuICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQuZnJvbURhdGEoZXhwb3J0ZWREYXRhKVxuXG4gICAgICAgICAgICB0aGlzLmRvd25sb2FkKFxuICAgICAgICAgICAgICAgIHRoaXMuc2lnbmF0dXJlUGFkLnRvRGF0YVVSTCh0eXBlLCB7IGluY2x1ZGVCYWNrZ3JvdW5kQ29sb3I6IHRydWUgfSksXG4gICAgICAgICAgICAgICAgYCR7ZmlsZW5hbWV9LiR7ZXh0ZW5zaW9ufWBcbiAgICAgICAgICAgIClcblxuICAgICAgICAgICAgY29uc3QgeyBkYXRhOiByZXN0b3JlZERhdGEgfSA9IHRoaXMucmVzdG9yZUZyb21FeHBvcnQoZXhwb3J0ZWREYXRhLCBjYW52YXNCYWNrZ3JvdW5kQ29sb3IsIGNhbnZhc1BlbkNvbG9yKVxuICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQuZnJvbURhdGEocmVzdG9yZWREYXRhKVxuICAgICAgICB9LFxuXG4gICAgICAgIHdhdGNoU3RhdGUoKSB7XG4gICAgICAgICAgICB0aGlzLnNpZ25hdHVyZVBhZC5hZGRFdmVudExpc3RlbmVyKFwiZW5kU3Ryb2tlXCIsIChlKSA9PiB7XG4gICAgICAgICAgICAgICAgdGhpcy5kaXJ0eSA9IHRydWU7XG5cbiAgICAgICAgICAgICAgICBpZiAoY29uZmlybWFibGUpIHtcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIHRoaXMuZG9uZSgpO1xuICAgICAgICAgICAgfSwgeyBvbmNlOiBmYWxzZSB9KTtcblxuICAgICAgICAgICAgdGhpcy4kd2F0Y2goXCJjb25maXJtZWRcIiwgKGNvbmZpcm1lZCkgPT4ge1xuICAgICAgICAgICAgICAgIGlmIChjb25maXJtYWJsZSAmJiAhY29uZmlybWVkKSB7XG4gICAgICAgICAgICAgICAgICAgIHRoaXMuc3RhdGUgPSBudWxsXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSlcbiAgICAgICAgfSxcblxuICAgICAgICB3YXRjaFJlc2l6ZSgpIHtcbiAgICAgICAgICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKFwicmVzaXplXCIsICgpID0+IHRoaXMucmVzaXplQ2FudmFzKTtcbiAgICAgICAgICAgIHRoaXMucmVzaXplQ2FudmFzKCk7XG4gICAgICAgIH0sXG5cbiAgICAgICAgLyoqXG4gICAgICAgICAqIFRvIGNvcnJlY3RseSBoYW5kbGUgY2FudmFzIG9uIGxvdyBhbmQgaGlnaCBEUEkgc2NyZWVucyBvbmUgaGFzIHRvIHRha2UgZGV2aWNlUGl4ZWxSYXRpbyBpbnRvIGFjY291bnQgYW5kIHNjYWxlIHRoZSBjYW52YXMgYWNjb3JkaW5nbHkuXG4gICAgICAgICAqL1xuICAgICAgICByZXNpemVDYW52YXMoKSB7XG4gICAgICAgICAgICBjb25zdCByYXRpbyA9IE1hdGgubWF4KHdpbmRvdy5kZXZpY2VQaXhlbFJhdGlvIHx8IDEsIDEpO1xuXG4gICAgICAgICAgICB0aGlzLiRyZWZzLmNhbnZhcy53aWR0aCA9IHRoaXMuJHJlZnMuY2FudmFzLm9mZnNldFdpZHRoICogcmF0aW87XG4gICAgICAgICAgICB0aGlzLiRyZWZzLmNhbnZhcy5oZWlnaHQgPSB0aGlzLiRyZWZzLmNhbnZhcy5vZmZzZXRIZWlnaHQgKiByYXRpbztcbiAgICAgICAgICAgIHRoaXMuJHJlZnMuY2FudmFzLmdldENvbnRleHQoXCIyZFwiKS5zY2FsZShyYXRpbywgcmF0aW8pO1xuICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQuY2xlYXIoKTtcbiAgICAgICAgfSxcblxuICAgICAgICB3YXRjaFRoZW1lKCkge1xuICAgICAgICAgICAgbGV0IHRoZW1lO1xuXG4gICAgICAgICAgICBpZiAodGhpcy4kc3RvcmUuaGFzT3duUHJvcGVydHkoJ3RoZW1lJykpIHtcbiAgICAgICAgICAgICAgICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcigndGhlbWUtY2hhbmdlZCcsIGUgPT4gdGhpcy5vblRoZW1lQ2hhbmdlZChlLmRldGFpbCkpXG5cbiAgICAgICAgICAgICAgICB0aGVtZSA9IHRoaXMuJHN0b3JlLnRoZW1lXG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIHdpbmRvd1xuICAgICAgICAgICAgICAgICAgICAubWF0Y2hNZWRpYSgnKHByZWZlcnMtY29sb3Itc2NoZW1lOiBkYXJrKScpXG4gICAgICAgICAgICAgICAgICAgIC5hZGRFdmVudExpc3RlbmVyKCdjaGFuZ2UnLCBlID0+IHRoaXMub25UaGVtZUNoYW5nZWQoZS5tYXRjaGVzID8gJ2RhcmsnIDogJ2xpZ2h0JykpXG5cbiAgICAgICAgICAgICAgICB0aGVtZSA9IHdpbmRvdy5tYXRjaE1lZGlhKCcocHJlZmVycy1jb2xvci1zY2hlbWU6IGRhcmspJykubWF0Y2hlcyA/ICdkYXJrJyA6ICdsaWdodCdcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgdGhpcy5vblRoZW1lQ2hhbmdlZCh0aGVtZSlcbiAgICAgICAgfSxcblxuICAgICAgICAvKipcbiAgICAgICAgICogVXBkYXRlIHRoZSBzaWduYXR1cmUgcGFkJ3MgcGVuIGNvbG9yIGFuZCBiYWNrZ3JvdW5kIGNvbG9yIHdoZW4gdGhlIHRoZW1lIGNoYW5nZXMuXG4gICAgICAgICAqIEBwYXJhbSB7J2RhcmsnfCdsaWdodCd9IHRoZW1lXG4gICAgICAgICAqL1xuICAgICAgICBvblRoZW1lQ2hhbmdlZCh0aGVtZSkge1xuICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQucGVuQ29sb3IgPSB0aGVtZSA9PT0gJ2RhcmsnID8gcGVuQ29sb3JPbkRhcmsgPz8gcGVuQ29sb3IgOiBwZW5Db2xvclxuICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQuYmFja2dyb3VuZENvbG9yID0gdGhlbWUgPT09ICdkYXJrJyA/IGJhY2tncm91bmRDb2xvck9uRGFyayA/PyBiYWNrZ3JvdW5kQ29sb3IgOiBiYWNrZ3JvdW5kQ29sb3JcblxuICAgICAgICAgICAgaWYgKCF0aGlzLnNpZ25hdHVyZVBhZC50b0RhdGEoKS5sZW5ndGgpIHtcbiAgICAgICAgICAgICAgICByZXR1cm5cbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gUmVwYWludCB0aGUgc2lnbmF0dXJlIHBhZCB3aXRoIHRoZSBuZXcgY29sb3JzXG4gICAgICAgICAgICBjb25zdCBkYXRhID0gdGhpcy5zaWduYXR1cmVQYWQudG9EYXRhKClcbiAgICAgICAgICAgIGRhdGEubWFwKGQgPT4ge1xuICAgICAgICAgICAgICAgIGQucGVuQ29sb3IgPSB0aGVtZSA9PT0gJ2RhcmsnID8gcGVuQ29sb3JPbkRhcmsgPz8gcGVuQ29sb3IgOiBwZW5Db2xvclxuICAgICAgICAgICAgICAgIGQuYmFja2dyb3VuZENvbG9yID0gdGhlbWUgPT09ICdkYXJrJyA/IGJhY2tncm91bmRDb2xvck9uRGFyayA/PyBiYWNrZ3JvdW5kQ29sb3IgOiBiYWNrZ3JvdW5kQ29sb3JcbiAgICAgICAgICAgICAgICByZXR1cm4gZFxuICAgICAgICAgICAgfSlcbiAgICAgICAgICAgIHRoaXMuc2lnbmF0dXJlUGFkLmNsZWFyKClcbiAgICAgICAgICAgIHRoaXMuc2lnbmF0dXJlUGFkLmZyb21EYXRhKGRhdGEpXG4gICAgICAgIH0sXG5cbiAgICAgICAgcHJlcGFyZVRvRXhwb3J0KCkge1xuICAgICAgICAgICAgLy8gQmFja3VwIGV4aXN0aW5nIGRhdGFcbiAgICAgICAgICAgIGNvbnN0IGRhdGEgPSB0aGlzLnNpZ25hdHVyZVBhZC50b0RhdGEoKVxuICAgICAgICAgICAgY29uc3QgY2FudmFzQmFja2dyb3VuZENvbG9yID0gdGhpcy5zaWduYXR1cmVQYWQuYmFja2dyb3VuZENvbG9yXG4gICAgICAgICAgICBjb25zdCBjYW52YXNQZW5Db2xvciA9IHRoaXMuc2lnbmF0dXJlUGFkLnBlbkNvbG9yXG5cbiAgICAgICAgICAgIC8vIFNldCBleHBvcnQgY29sb3JzXG4gICAgICAgICAgICB0aGlzLnNpZ25hdHVyZVBhZC5iYWNrZ3JvdW5kQ29sb3IgPSBleHBvcnRCYWNrZ3JvdW5kQ29sb3IgPz8gdGhpcy5zaWduYXR1cmVQYWQuYmFja2dyb3VuZENvbG9yXG4gICAgICAgICAgICBkYXRhLm1hcChkID0+IGQucGVuQ29sb3IgPSBleHBvcnRQZW5Db2xvciA/PyBkLnBlbkNvbG9yKVxuXG4gICAgICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgICAgIGRhdGEsXG4gICAgICAgICAgICAgICAgY2FudmFzQmFja2dyb3VuZENvbG9yLFxuICAgICAgICAgICAgICAgIGNhbnZhc1BlbkNvbG9yLFxuICAgICAgICAgICAgfVxuICAgICAgICB9LFxuXG4gICAgICAgIHJlc3RvcmVGcm9tRXhwb3J0KGRhdGEsIGNhbnZhc0JhY2tncm91bmRDb2xvciwgY2FudmFzUGVuQ29sb3IpIHtcbiAgICAgICAgICAgIC8vIFJlc3RvcmUgcHJldmlvdXMgZGF0YVxuICAgICAgICAgICAgdGhpcy5zaWduYXR1cmVQYWQuYmFja2dyb3VuZENvbG9yID0gY2FudmFzQmFja2dyb3VuZENvbG9yXG4gICAgICAgICAgICBkYXRhLm1hcChkID0+IGQucGVuQ29sb3IgPSBjYW52YXNQZW5Db2xvcilcblxuICAgICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgICAgICBkYXRhLFxuICAgICAgICAgICAgfVxuICAgICAgICB9LFxuXG4gICAgICAgIGRvd25sb2FkKGRhdGEsIGZpbGVuYW1lKSB7XG4gICAgICAgICAgICBjb25zdCBsaW5rID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYScpO1xuXG4gICAgICAgICAgICBsaW5rLmRvd25sb2FkID0gZmlsZW5hbWU7XG4gICAgICAgICAgICBsaW5rLmhyZWYgPSBkYXRhO1xuICAgICAgICAgICAgZG9jdW1lbnQuYm9keS5hcHBlbmRDaGlsZChsaW5rKTtcbiAgICAgICAgICAgIGxpbmsuY2xpY2soKTtcbiAgICAgICAgICAgIGRvY3VtZW50LmJvZHkucmVtb3ZlQ2hpbGQobGluayk7XG4gICAgICAgIH0sXG5cbiAgICAgICAgZXZlbnRMaXN0ZW5lcnM6IHtcbiAgICAgICAgICAgIFsnQHJlbG9hZC1zaWduYXR1cmUtY29tcG9uZW50LndpbmRvdyddKGV2ZW50KSB7XG4gICAgICAgICAgICAgICAgdGhpcy5pbml0U2lnbmF0dXJlUGFkKCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0lBUWEsY0FBSztFQU1oQixZQUFZLEdBQVcsR0FBVyxVQUFtQixNQUFhO0FBQ2hFLFFBQUksTUFBTSxDQUFDLEtBQUssTUFBTSxDQUFDLEdBQUc7QUFDeEIsWUFBTSxJQUFJLE1BQU0sc0JBQXNCLENBQUMsS0FBSyxDQUFDLEdBQUc7O0FBRWxELFNBQUssSUFBSSxDQUFDO0FBQ1YsU0FBSyxJQUFJLENBQUM7QUFDVixTQUFLLFdBQVcsWUFBWTtBQUM1QixTQUFLLE9BQU8sUUFBUSxLQUFLLElBQUc7O0VBR3ZCLFdBQVcsT0FBaUI7QUFDakMsV0FBTyxLQUFLLEtBQ1YsS0FBSyxJQUFJLEtBQUssSUFBSSxNQUFNLEdBQUcsQ0FBQyxJQUFJLEtBQUssSUFBSSxLQUFLLElBQUksTUFBTSxHQUFHLENBQUMsQ0FBQzs7RUFJMUQsT0FBTyxPQUFpQjtBQUM3QixXQUNFLEtBQUssTUFBTSxNQUFNLEtBQ2pCLEtBQUssTUFBTSxNQUFNLEtBQ2pCLEtBQUssYUFBYSxNQUFNLFlBQ3hCLEtBQUssU0FBUyxNQUFNOztFQUlqQixhQUFhLE9BQWlCO0FBQ25DLFdBQU8sS0FBSyxTQUFTLE1BQU0sT0FDdkIsS0FBSyxXQUFXLEtBQUssS0FBSyxLQUFLLE9BQU8sTUFBTSxRQUM1Qzs7QUFFUDtJQzFDWSxlQUFBLFFBQU07RUFDVixPQUFPLFdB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
