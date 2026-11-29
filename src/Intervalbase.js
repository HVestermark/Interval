////////////////////////////////////////////////////////////////////////////
//
//                       Copyright (c) 2018-2026
//                       Henrik Vestermark
//                       Denmark
//
//                       All Rights Reserved
//
//   This source file is subject to the terms and conditions of the
//   Henrik Vestermark License Agreement which restricts the manner
//   in which it may be used.
//   Mail: hve@hvks.com
//
/////////////////////////////////////////////////////////////////////////////
//
// Module name     :   intervalbase.js
// Module ID Nbr   :   
// Description     :   Javascript interval base class
// --------------------------------------------------------------------------
// Change Record   :   
//
// Version	Author/Date		Description of changes
// -------  ---------------	----------------------
// 01.01	HVE/2018-Nov-05	Initial release
// 01.02	HVE/2018-Dec-28 Testing
// 01.03	HVE/09-May-2021	Use new.target to check if invoked as conversion or constructor
// 01.04	HVE/10-May-2021 Added notequal() pototype. Change .. to be the 
//							Interval range (from ;) in parseInterval()
// 01.05	HVE/18-May-2021	Added function exp(), log(), log10(), pow(), sinh(), cosh()
//							tanh(), asinh(), acosh(), atanh()
// 01.06	HVE/20-May-2012 Added trigonometric function sin(),cos(),tan(),
//							asin(),acos(),atan()
// 01.07	HVE/22-May-2021 Added center(), width(), in()
// 01.08	HVE/25-May-2021	Added support for open and closed intervals
// 01.09	HVE/26-Jun-2021	Fixed abug in the function _twoproduct
// 01.10	HVE/26-Jul-2021	Improved accuracy of trigonometric functions and corrected bugs
// 02.00    HVE/11-Apr-2024 New algorithm for all the trigonometric function increasing speed and accuracy
// 02.01    HVE/12-Apr-2024 New algorithm for Math.succ() and Math.pred() also correcting some bugs
// 02.02    HVE/15-Apr-2024 New algorithm for log(x), exp(x) and log10(x) increasing speed and accuracy
// 02.03    HVE/16-Apr-2024 Change name of method and functions to be complaint with the IEEE1788 interval standard
// 02.04    HVE/15-Jan-2026 Added IEEE1788 interval.hull() and correctly now handles Interval.NaI() (Not an Interval)
// 02.05    2026-Nov-28     Correctness release. Results that did not contain the true value:
//                          sin([6,8]) and cos([3,9]) missed the extreme +1/-1 when the interval wrapped past 2pi;
//                          sqr() had no outward rounding and gave [0,0] for sqr(1e-200); sqr([-3,-2]) gave [0,9];
//                          pow([-2,3],2) gave [4,9], pow([2,3],0.5) rounded the lower bound up, pow([-2,-2],[1,3])
//                          missed (-2)^2; atan2([1,2],[-2,-1]) gave a point; mul([0,1],[1,inf]) gave NaI (0*inf).
//                          New directed-rounding kernels _addRound, _mulRound, _divRound, _ipowRound also make
//                          overflow safe (a lower bound never becomes +Infinity for a finite value) and treat
//                          the underflow range conservatively. _twoproduct scaled by 2^-53 instead of 2^-28.
//                          Math.succ/Math.pred polyfill: below 2^-1021 succ(x) returned x (x+|x|*2^-1074 underflowed).
//                          Rewritten: sin, cos, tan (robust critical-point test), sqr, pow (exact integer powers
//                          for any sign, exp(y*log(x)) otherwise), div (IEEE 1788 cases when 0 is in the divisor:
//                          1/[0,2] = [0.5,inf], x/[0,0] = empty), atan2 (all corners, branch cut, origin).
//                          sinh, cosh, tanh, asinh, acosh, atanh evaluate the endpoints (cosh([-1,1]) was
//                          [0.37,2.72], tanh([-1,1]) had upper bound 5.6, asinh(-1e8) was [-inf,-18]).
//                          IEEE 1788 domains: log, log10, asin, acos, acosh, atanh, sqrt, pow restrict the input
//                          to the domain and return the empty interval (decoration TRV) outside it, not NaI.
//                          Decorations: COM only for bounded intervals (DAC when unbounded), neg() kept TRV/DAC
//                          (sub() lost it), overflow tested with || (was &&), log([0,1]) is TRV.
//                          mul() and div() return closed intervals (the open ends were combined as for add(),
//                          which can exclude an endpoint the product reaches: [0,1]*(0,1] contains 0).
//                          Open/closed endpoints: equal() compared undefined fields, so [1,2] == (1,2); in()
//                          ignored open ends; neg() and abs() lost or mixed up the open ends; "(1)" parsed as [1,1].
//                          parseInterval: invalid input threw ReferenceError (interval.NaI); now accepts Infinity,
//                          inf, omitted bounds "[1,]", ";" as separator, [empty], [entire], [NaI]; no RegExp.$n.
//                          A literal interval is COM when bounded (was DAC for inexact decimals).
//                          isPoint() was true for the empty interval. Interval(null) threw. Constants are frozen.
//                          toString() and friends print [NaI]. Added Interval.entire(). Node export.
//
// End of Change Record
//
/////////////////////////////////////////////////////////////////////////////

// Conversion without 'new'
//let b = Complex(2, 3); // Complex { x: 2, y: 3 }
//
// Interval Class for arithmetic operations with intervals.
// Supports creation with 2, 1, or no arguments, ensuring x, y are valid numbers.
// Can be invoked as a conversion function or as a constructor
// in any case a new interval object is returned
// The interval class type is defined as either
//  0: EMPTY, 1: [], 2:(], 3:[), 4:()
//
/// @brief Interval constructor and conversion function.
/// 
/// Can be invoked with or without `new`.
/// Supports:
///   - Empty interval: Interval()
///   - Singleton: Interval(x)
///   - Bounded interval: Interval(lo, hi)
///   - Open/closed specification: Interval(lo, hi, "[)")
///   - String parsing: Interval("0.1"), Interval("[0.1,0.2]")
///
/// String inputs are parsed using `parseInterval()` and produce
/// outward-rounded enclosures for inexact decimals per IEEE1788.
///
/// @param {...any} args Constructor arguments
/// @returns {Interval} Newly constructed interval
function Interval(...args) {
    // Handling invocation without 'new' (as a conversion rather than construction)
    if (!new.target) {
        if (args[0] instanceof Interval) return args[0];
        else return new Interval(...args);
    }
    
    // STRING INPUT ROUTE: parse and return immediately
    // Supports new Interval("0.1"), new Interval("[0.1,0.2]"), etc.
    if (args.length >= 1 && typeof args[0] === "string") {
        // If they also provided a pattern, keep your existing parseInterval behavior
        // parseInterval already handles optional brackets/parentheses in the string
        return parseInterval(args[0]);
    }

    // Handle invocation with new below
    let lowerBound, upperBound, leftInclusive, rightInclusive, type;

    // Adjust arguments if invoked with a string as the second argument
    if (args.length === 2 && typeof args[1] === "string") {
        args[2] = args[1];
        args[1] = args[0];
    }
    
    // Set bounds based on the number of arguments
    switch (args.length) {
        case 0: // Empty Interval
            lowerBound = upperBound = undefined;
            type=0; // [EMPTY]
            leftInclusive = rightInclusive = 0;
            break;
        case 1: // Singleton Interval
            lowerBound = upperBound = args[0];
            leftInclusive = rightInclusive = 0;
            type=1; //[a]
            break;
        case 2: // Bare interval
            lowerBound = args[0];
            upperBound = args[1];
            if(upperBound==undefined)
                upperBound=lowerBound; // Singleton interval
            leftInclusive = rightInclusive = 0;
            type=1; //[a,b]
            break;
        default:
            // Handling more than 2 arguments with inclusivity specified as a string
            lowerBound = args[0];
            upperBound = args[1];
            if(upperBound==undefined)
                upperBound=lowerBound; // Singleton interval
            leftInclusive = rightInclusive = 0;
            if (typeof args[2] === "string") {
                leftInclusive = args[2].charAt(0) === "[" ? 0 : 1;
                rightInclusive = args[2].charAt(1) === "]" ? 0 : 1;
            }
            type=1+leftInclusive+2*rightInclusive;
            break;
    }

    if(lowerBound==undefined&&upperBound==undefined)
        type=Interval._EMPTY; // Undefined intervals is also the empty interval
    if(lowerBound==upperBound&&type>1)
        {// Open Singleton interval is the empty interval
        lowerBound=upperBound=undefined;
        type=0; // Set Empty Interval
        }
    this.left = lowerBound;
    this.right = upperBound;
    this.type = type;
    // Decoration flag according to the IEEE1788 standard: COM is only for bounded intervals
    if(type==Interval._EMPTY) // Is EMPTY Interval?
        this.decoration=Interval._TRV;
    else if (Number.isNaN(this.left) || Number.isNaN(this.right))
        this.decoration=Interval._ILL;
    else if (!Number.isFinite(this.left) || !Number.isFinite(this.right))
        this.decoration=Interval._DAC;
    else
        this.decoration=Interval._COM;
}


// Decoration 
// There are 5 decorations values in the IEEE1788 standard
// Common:	COM, bounded, nonempty and the computed interval(fx) is bounded
// Defined & Continuous: DAC, nonempty and continuous
// Defined: DEF, nonempty
// Trivial: TRV, always true, no information is given
// Ill-formed: ILL, Not an Interval (NAI)
// Compute: COMPUTE is just a trigger for that the interval decoration has to be re-computed for the interval
//
//Interval._Compute=0;
Interval._ILL=1;
Interval._TRV=2;
Interval._DEF=3;
Interval._DAC=4;
Interval._COM=5;
Interval._COMPUTE=6;

// The interval class type is defined as either
//  0: EMPTY, 1: [], 2:(], 3:[), 4:()
Interval._EMPTY=0;
Interval._CLOSED=1;
Interval._LEFT_OPEN=2;
Interval._RIGHT_OPEN=3;
Interval._OPEN=4;

// ---- Special interval constructors ----

/// @brief Construct a NaI (Not an Interval).
/// 
/// Represents an ill-formed interval as defined by IEEE1788.
/// All operations involving NaI propagate NaI.
/// 
/// @returns {Interval} NaI interval with decoration ILL
Interval.NaI = function () {
    let x = new Interval();
    x.left = NaN;
    x.right = NaN;
    x.decoration = Interval._ILL;
    return x;
};

/// @brief Construct the empty interval ∅.
/// 
/// @returns {Interval} Empty interval
Interval.empty = function () {
    return new Interval();
};

/// @brief Library version
Interval.version = "02.05";

/// @brief Construct the entire real line [-inf,+inf] (decoration DAC).
///
/// @returns {Interval} Entire interval
Interval.entire = function () {
    return new Interval(Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
};

/// @brief An Interval argument as an Interval: a Number becomes a point, a string is parsed
/// @private
Interval._arg = function (x) {
    return (x instanceof Interval) ? x : new Interval(x);
};

function leftIsLess(a, b) {
    // true if a’s left endpoint is strictly less than b’s left endpoint
    if (a.inf() < b.inf()) return true;
    if (a.inf() > b.inf()) return false;

    // Same numeric endpoint: open is "greater" than closed on the left
    // because (x,...) excludes x, so it starts after x.
    const aClosed = (a.intervaltype() === Interval._CLOSED || a.intervaltype() === Interval._RIGHT_OPEN);
    const bClosed = (b.intervaltype() === Interval._CLOSED || b.intervaltype() === Interval._RIGHT_OPEN);
    return aClosed && !bClosed; // closed is less than open at same left value
}

function rightIsLess(a, b) {
    // true if a’s right endpoint is strictly less than b’s right endpoint
    if (a.sup() < b.sup()) return true;
    if (a.sup() > b.sup()) return false;

    // Same numeric endpoint: open is "less" than closed on the right
    // because (...,x) excludes x, so it ends before x.
    const aClosed = (a.intervaltype() === Interval._CLOSED || a.intervaltype() === Interval._LEFT_OPEN);
    const bClosed = (b.intervaltype() === Interval._CLOSED || b.intervaltype() === Interval._LEFT_OPEN);
    return !aClosed && bClosed; // open is less than closed at same right value
}

function leftIsLessOrEqual(a, b) {
    return leftIsLess(a, b) || (!leftIsLess(b, a));
}

function rightIsLessOrEqual(a, b) {
    return rightIsLess(a, b) || (!rightIsLess(b, a));
}


// Class properties
Interval.zero = new Interval(0);
Interval.one = new Interval(1);
Interval.LN10= new Interval(2.3025850929940455,2.3025850929940459);
Interval.LN2= new Interval(0.69314718055994529,0.69314718055994540);
Interval.E= new Interval(2.7182818284590451,2.7182818284590455);
Interval.PI= new Interval(3.1415926535897931,3.1415926535897936);
Interval.SQRT2= new Interval(1.4142135623730947,1.4142135623730951);
// The constants are shared, so they are frozen: Interval.PI.leftinterval(0) can no longer change pi for everyone
Object.freeze(Interval.zero); Object.freeze(Interval.one); Object.freeze(Interval.LN10); Object.freeze(Interval.LN2);
Object.freeze(Interval.E); Object.freeze(Interval.PI); Object.freeze(Interval.SQRT2);



////////////////////////////////////////////////////////////////////////
//
// Start Polyfill function for various c++ functions not available in 
// JavaScript yet
//  Math.ipow() 
//  Math.ldexp()
//  Math.frexp()
//  Math.nextafter()
//  Math.succ()
//  Math.pred()
//  Math.fma()
//  Number.EPSILON
//
////////////////////////////////////////////////////////////////////////
// Polyfill Math.ipow, Math.ldexp. Math.succ(), Math.pred(), Math.nextafter() and Number.EPSILON 
// if they do not exist
if (typeof Math.ipow === "undefined") {
  Math.ipow = function(base, exponent) {
    if (exponent === Number.POSITIVE_INFINITY) return Number.POSITIVE_INFINITY;
    let result = 1;
    while (exponent > 0) {
      if (exponent & 1) result *= base;
      exponent >>= 1;
      base *= base;
    }
    return result;
  };
}
// ldexp()
if (typeof Math.ldexp === "undefined") {
  Math.ldexp = function(mantissa, exponent) {
    return mantissa * 2 ** exponent;
  };
}
// frexp()
if (typeof Math.frexp === "undefined") {
  Math.frexp = function(value) {
    if(value===0) return [value,0];
    if(!Number.isFinite(value)) return [value,0];
    let exponent=Math.max(-1023,Math.floor(Math.log2(Math.abs(value)))+1);
    let fraction=value/Math.pow(2,exponent);
    // adjust for rounding
    if(Math.abs(fraction)>=2) 
        {fraction/=2;
        exponent+=1;}
    else if(Math.abs(fraction)<1)
        {fraction *=2;
        exponent-=1;}
    return [fraction,exponent];
  };
}
// Machine Epsilon
if (typeof Number.EPSILON === "undefined") {
  Number.EPSILON = Math.pow(2, -52);
}
// Correctly compute the successor of a floating-point number
if (typeof Math.succ === "undefined") {
    Math.succ = function(x) 
    {
    if (Number.isNaN(x) || !Number.isFinite(x)) 
        return x;
    if (x === Number.NEGATIVE_INFINITY)
        return -Number.MAX_VALUE;
    if (x === Number.MAX_VALUE) 
        return Number.POSITIVE_INFINITY;
    if (x === 0) 
        return Number.MIN_VALUE;
    
    let a=Math.abs(x); 
    if(a>=Interval._th1) 
        return x+a*Interval._c1;
    if(a<Interval._th2)   // 02.05: add 2^-1074 itself (x+a*2^-1074 underflowed to x, so succ(x) was x)
        return x+Interval._c1074;  
    let c=Interval._c53p*x;
    let e=Interval._c1*Math.abs(c);
    return (c+e)*Interval._c53;     
    };
}
// Correctly compute the predecessor of a floating-point number
if (typeof Math.pred === "undefined") {
    Math.pred = function(x) 
    {
    if (Number.isNaN(x) || !Number.isFinite(x)) 
        return x;
    if (x === Number.POSITIVE_INFINITY) 
        return Number.MAX_VALUE;
    if (x === -Number.MAX_VALUE)
        return Number.NEGATIVE_INFINITY;
    if (x === 0) 
        return -Number.MIN_VALUE;
    
    let a=Math.abs(x); 
    if(a>=Interval._th1) 
       return x-a*(Interval._c1);
	if(a<Interval._th2)   // 02.05: subtract 2^-1074 itself
        return x-Interval._c1074;
	let c=Interval._c53p*x; 
    let e=Interval._c1*Math.abs(c); 
	return (c-e)*Interval._c53;
  }; 
}
// nextafter()
if (typeof Math.nextafter === "undefined") {
    Math.nextafter = function(x,y) 
    {
    // Check for special cases first
    if (Number.isNaN(x) || Number.isNaN(y)) return NaN; // NaN handling
    if (x === y) return y; // If the numbers are the same, return y
    if (x === 0) return y > 0 ? Math.succ(x) : Math.pred(x); // Handling zero
    if (y > x) {
        // If y is greater than x, we move upwards (towards positive infinity)
        let next = Math.succ(x);
        // If the successor of x is greater than y, then x was the closest to y
        if (next > y) return x;
        return next;
    } else {
        // If y is less than x, we move downwards (towards negative infinity)
        let prev = Math.pred(x);
        // If the predecessor of x is less than y, then x was the closest to y
        if (prev < y) return x;
        return prev;
        }
    };
}

// fma()
if (typeof Math.fma === "undefined") {
    Math.fma =function fma(a, b, c) {
    // First, multiply a and b accurately
    let [product, productError] = Interval._twoproduct(a, b);
    // Then, add the main product to c accurately
    let [sum, sumError] = Interval._twosum(product, c);
    // If there's remaining error that wasn't accounted in the main sum, add it
    sum += sumError+productError;
    return sum;
    };
}

/* OLD 
// Add Math.ipow() & Math.ldexp() if not there already 
if(Math.ipow===undefined) 
	Math.ipow=function(b,e) {var res; if(e==Number.POSITIVE_INFINITY) return Number.POSITIVE_INFINITY; for(res=1;e>0;b*=b) {if(e&0x1) res*=b; e>>=1;} return res;}
if(Math.ldexp===undefined)
	Math.ldexp=function(m,e) 
    {var i,res=m,steps=Math.min(3,Math.ceil(Math.abs(e)/1023)); 
    for(i=0;i<steps;++i) 
        res*=Math.pow(2,Math.floor((e+i)/steps));
    return Number(res);
    }
if(Number.EPSILON===undefined) 
	Number.EPSILON=Math.ldexp(1,-52);
*/

////////////////////////////////////////////////////////////////////////
//
// END Polyfill function for various c++ functions not available in 
// JavaScript yet
//
////////////////////////////////////////////////////////////////////////

////////////////////////////////////////////////////////////////////////
//
// LOW LEVEL functions or constants
//  Interval._twosum()
//  Interval._split()
//  Interval._twoproduct()
//  Interval.succ()
//  Interval.pred()
//
////////////////////////////////////////////////////////////////////////

/// @name Low-level directional rounding support (Kashiwagi / Rump)
/// @brief Constants and helper kernels for error-free transforms and nextafter-like rounding.
///
/// These constants and kernels are used to emulate directed rounding and to
/// obtain tight enclosures when building interval results.
/// Based on: “Emulation of directional rounding only recently”, Masahide Kashiwagi
/// (version referenced in this code: 9 June 2014).
///
/// The constants are powers of two and scaling factors used to:
/// - avoid overflow in intermediate products
/// - handle subnormal values
/// - implement Dekker/Veltkamp split and error tracking
///
/// @note The implementation assumes IEEE-754 binary64 (JavaScript Number).
/// @{

/// @brief Threshold for scaling operands to avoid overflow in two-product.
Interval._th  = Math.ldexp(1, 996);
/// @brief Upper threshold for succ/pred handling in Rump-style method.
Interval._th1 = Math.ldexp(1, -969);
/// @brief Lower threshold for subnormal region handling.
Interval._th2 = Math.ldexp(1, -1021);
/// @brief Small constant used in scaling and rounding (2^-53 + 2^-105).
Interval._c1  = Math.ldexp(1, -53) + Math.ldexp(1, -105);
/// @brief 2^-28.
Interval._c28 = Math.ldexp(1, -28);
/// @brief 2^28.
Interval._c28p = Math.ldexp(1, 28);
/// @brief 2^-53.
Interval._c53 = Math.ldexp(1, -53);
/// @brief 2^53.
Interval._c53p = Math.ldexp(1, 53);
/// @brief 2^-105.
Interval._c105 = Math.ldexp(1, -105);
/// @brief 2^105.
Interval._c105p = Math.ldexp(1, 105);
/// @brief 2^106.
Interval._c106p = Math.ldexp(1, 106);
/// @brief 2^537, scaling constant used in directional rounding emulation.
Interval._c537p = Math.ldexp(1, 537);
/// @brief 2^918, scaling constant used in directional rounding emulation.
Interval._c918p = Math.ldexp(1, 918);
/// @brief 2^-1074, smallest positive subnormal binary64 value.
Interval._c1074 = Math.ldexp(1, -1074);

/// @}

/// @brief Error-free transform for addition (FastTwoSum variant).
///
/// Computes x = a + b and an error term y such that:
///   a + b = x + y   (exact in real arithmetic)
///
/// The implementation chooses the stable form based on |a| vs |b|.
/// If overflow occurs (x is not finite), the error term is forced to 0.
///
/// @param {number} a First addend
/// @param {number} b Second addend
/// @returns {number[]} Tuple [x, y] where x is the rounded sum and y is the exact rounding error
Interval._twosum = function(a, b) {
    let x = a + b;
    let y = Math.abs(a) > Math.abs(b) ? b - (x - a) : a - (x - b);
    if (!Number.isFinite(x)) // If overflow occurs then set err=0
        y=0; 
  return [x, y];
}

/// @brief Split a double into high and low parts (Dekker/Veltkamp split).
///
/// Produces x and y such that:
///   a = x + y  (exact)
/// and x contains the leading significand bits of a, while y contains the remainder.
///
/// Used by two-product to compute an exact product error term.
///
/// @param {number} a Input value
/// @returns {number[]} Tuple [x, y] with a = x + y exactly
Interval._split = function(a) {
  let temp = a * (Math.ldexp(1, 27) + 1);
  let x = temp - (temp - a);
  let y = a - x;
  return [x, y];
}

/// @brief Error-free transform for multiplication (TwoProduct with scaling).
///
/// Computes x = a*b and an error term y such that:
///   a*b = x + y   (exact in real arithmetic, when representable)
///
/// Enhancements in this implementation:
/// - Scales operands when |a| or |b| are large to reduce overflow risk.
/// - Handles overflow by forcing error term to 0 when x is not finite.
/// - Includes a subnormal/underflow check: when x is non-zero but subnormal,
///   recomputes the error term using scaled mantissas from frexp().
///
/// @param {number} a First factor
/// @param {number} b Second factor
/// @returns {number[]} Tuple [x, y] where x is the rounded product and y is the exact rounding error
Interval._twoproduct = function(a, b) {var an,bn;
  // Scale by 2^-28 and 2^28 so an*bn = a*b exactly (02.05: the factor was _c1 = 2^-53+2^-105, not a power of two)
  if(Math.abs(a)>Interval._th) {an=a*Interval._c28;bn=b*Interval._c28p;}
  else if(Math.abs(b)>Interval._th)   {an=a*Interval._c28p;bn=b*Interval._c28;}  
  else {an=a;bn=b;}  
  let x = a * b;
  let splitA = Interval._split(an);
  let splitB = Interval._split(bn);                                   
  /*OLD 
    let y = Math.abs(x) > Interval._th2 ?
    splitA[1] * splitB[1] - ((((x * 0.5) - (splitA[0] * 0.5) * splitB[0]) * 2 - splitA[1] * splitB[0]) - splitA[0] * splitB[1]) :
    splitA[1] * splitB[1] - (((x - splitA[0] * splitB[0]) - splitA[1] * splitB[0]) - splitA[0] * splitB[1]);
  */
                                         
  let t1= Math.abs(x) > Interval._th2 ? ((-x*0.5) + (splitA[0]*0.5) * splitB[0])*2:  -x + splitA[0] * splitB[0];
  let t2=t1 + splitA[0] * splitB[1];
  let t3=t2 + splitA[1] * splitB[0];
  let errnew=t3 + splitA[1] * splitB[1];
  let y=errnew;
 //if(!Number.isNaN(errnew)&&errnew!=y)  // DEBUG
//     alert("err discrepancy in _twoproduct")// DEBUG
  if (!Number.isFinite(x)) // If overflow occurs then set err=0
      y=0;
  if (x != 0 && Math.abs(x) < Number.MIN_VALUE) // Test for underflow conditions
	{// Recalculate the err using the scale products
		let ascale=Math.frexp(a);  // ascale [1.0,2.0)
		let bscale=Math.frexp(b);  // bscale [1.0,2.0)
		let p2=Interval._twoproduct(ascale[0],bscale[0]);
        y=p2[1];
    }  
  return [x, y];
}

/// @brief Directed rounding upward: successor floating-point number.
///
/// Returns the next representable binary64 number greater than x.
/// This function is used to outward-round upper bounds.
///
/// Current code path delegates to Math.succ(x).
/// The remaining body contains a Rump-style fallback implementation.
///
/// @param {number} x Input value
/// @returns {number} Next representable floating-point value greater than x
Interval.succ=function(x) {
    return Math.succ(x); }

/// @brief Directed rounding downward: predecessor floating-point number.
///
/// Returns the next representable binary64 number less than x.
/// This function is used to outward-round lower bounds.
///
/// Current code path delegates to Math.pred(x).
/// The remaining body contains a Rump-style fallback implementation.
///
/// @param {number} x Input value
/// @returns {number} Next representable floating-point value less than x
Interval.pred=function(x) {
    return Math.pred(x); }

/// @brief Below this magnitude the error-free product is not reliable (underflow), so bounds are widened by one ulp
Interval._tiny = Math.ldexp(1, -960);

/// @brief One ulp down / up. A +Infinity lower bound (or -Infinity upper bound) of a real value becomes
///        the largest finite number, since the exact value is finite.
Interval._lo = function (v) { return v === Number.POSITIVE_INFINITY ? Number.MAX_VALUE : Math.pred(v); };
Interval._hi = function (v) { return v === Number.NEGATIVE_INFINITY ? -Number.MAX_VALUE : Math.succ(v); };
/// @brief Two ulps down / up, for library functions whose error is not known to be below one ulp
Interval._lo2 = function (v) { return Interval._lo(Interval._lo(v)); };
Interval._hi2 = function (v) { return Interval._hi(Interval._hi(v)); };

/// @brief a+b rounded down (up=false) or up (up=true), using the exact error of the sum
Interval._addRound = function (a, b, up) {
    const [s, e] = Interval._twosum(a, b);
    if (!Number.isFinite(s)) {
        if (Number.isFinite(a) && Number.isFinite(b))      // overflow: the exact sum is finite
            return up ? (s > 0 ? s : -Number.MAX_VALUE) : (s < 0 ? s : Number.MAX_VALUE);
        return s;
    }
    if (up) return e > 0 ? Math.succ(s) : s;
    return e < 0 ? Math.pred(s) : s;
};

/// @brief a*b rounded down or up. As IEEE 1788 requires for interval bounds, 0 times anything
///        (also infinity) is 0.
Interval._mulRound = function (a, b, up) {
    if (Number.isNaN(a) || Number.isNaN(b)) return NaN;
    if (a === 0 || b === 0) return 0;
    const p = a * b;
    if (!Number.isFinite(p)) {
        if (Number.isFinite(a) && Number.isFinite(b))      // overflow: the exact product is finite
            return up ? (p > 0 ? p : -Number.MAX_VALUE) : (p < 0 ? p : Number.MAX_VALUE);
        return p;
    }
    if (Math.abs(p) < Interval._tiny)                     // near underflow: widen by one ulp
        return up ? Math.succ(p) : Math.pred(p);
    const e = Interval._twoproduct(a, b)[1];
    if (up) return e > 0 ? Math.succ(p) : p;
    return e < 0 ? Math.pred(p) : p;
};

/// @brief a/b rounded down or up (b != 0). The sign of the exact residual a - q*b tells on which
///        side of a/b the rounded quotient q lies.
Interval._divRound = function (a, b, up) {
    const q = a / b;
    if (Number.isNaN(q)) return q;
    if (!Number.isFinite(q)) {
        if (Number.isFinite(a) && Number.isFinite(b))      // overflow: the exact quotient is finite
            return up ? (q > 0 ? q : -Number.MAX_VALUE) : (q < 0 ? q : Number.MAX_VALUE);
        return q;
    }
    if (!Number.isFinite(a) || !Number.isFinite(b) || a === 0) return q;   // inf/x, x/inf, 0/x are exact
    if (q === 0)                                          // underflow to zero: the exact quotient is tiny, not 0
        return ((a > 0) === (b > 0)) ? (up ? Number.MIN_VALUE : 0) : (up ? 0 : -Number.MIN_VALUE);
    if (Math.abs(q) < Interval._tiny || Math.abs(a) < Interval._tiny)
        return up ? Math.succ(q) : Math.pred(q);
    const [p, e] = Interval._twoproduct(q, b);
    const r = (a - p) - e;                                // a - q*b; a-p is exact (Sterbenz)
    if (r === 0) return q;
    const below = (r > 0) === (b > 0);                    // q < a/b
    if (up) return below ? Math.succ(q) : q;
    return below ? q : Math.pred(q);
};

/// @brief x^k for x >= 0 and an integer k >= 0, rounded down or up (repeated squaring)
Interval._ipowRound = function (x, k, up) {
    let r = 1, b = x;
    while (k > 0) {
        if (k % 2 === 1) r = Interval._mulRound(r, b, up);
        k = Math.floor(k / 2);
        if (k > 0) b = Interval._mulRound(b, b, up);
        if (!up) { r = Math.max(r, 0); b = Math.max(b, 0); }    // the exact values are >= 0
    }
    return r;
};

/// @brief Does [l,r] contain c + k*period for some integer k? Conservative: also true when such a
///        point lies within a few ulps of an endpoint, so a critical point is never missed.
Interval._hits = function (l, r, c, period) {
    if (!Number.isFinite(l) || !Number.isFinite(r)) return true;
    const tol = 8 * Number.EPSILON * Math.max(1, Math.abs(l), Math.abs(r));
    const k = Math.ceil((l - tol - c) / period);
    return c + k * period <= r + tol;
};


////////////////////////////////////////////////////////////////////////
//
// END LOW LEVEL functions and constants
//
////////////////////////////////////////////////////////////////////////

////////////////////////////////////////////////////////////////////////
//
// Class Prototypes
//
////////////////////////////////////////////////////////////////////////

///////////////////////////////////////////////////////////////////////////////
///
/// Interval prototype methods
///
/// Utility and inspection methods operating on a single interval instance.
/// These methods do not modify global state and generally return numeric
/// summaries or perform simple queries.
///
/// Summary:
///   radius()        – Half width of the interval
///   center()        – Midpoint of the interval
///   width()         – Interval diameter
///   mag()           – Magnitude: max(|inf|, |sup|)
///   mig()           – Mignitude: min(|inf|, |sup|)
///   in(x)           – Membership / containment test
///   valueOf()       – Numeric coercion (returns lower bound)
///
///   intervaltype()  – Get or set endpoint openness / EMPTY type
///   intervaldecoration() – Get or set IEEE1788 decoration
///
///   leftinterval()  – Get or set left endpoint
///   rightinterval() – Get or set right endpoint
///
///   inf()            – Infimum of the interval
///   sup()            – Supremum of the interval
///   toArray()        – Convert to numeric bounds [inf, sup]
///
/// Notes:
/// - Methods returning numeric values return NaN for empty intervals.
/// - No outward rounding is applied to center(), radius(), or width().
/// - valueOf() is a convenience conversion and does not represent
///   the exact interval value.
///
/// These methods follow IEEE 1788 intent where applicable,
/// but are primarily intended for inspection and utility purposes.
///
///////////////////////////////////////////////////////////////////////////////


/// @brief Radius of the interval.
///
/// Defined as (right − left) / 2.
/// Returns NaN for empty intervals.
///
/// @returns {number} Interval radius or NaN if empty
Interval.prototype.radius=function() {
    if(this.isEmpty()) return NaN;
    return (this.right-this.left)/2;}

/// @brief Center (midpoint) of the interval.
///
/// Defined as (left + right) / 2.
/// Returns NaN for empty intervals.
///
/// @returns {number} Interval center or NaN if empty
Interval.prototype.center=function() {
    if(this.isEmpty()) return NaN;
	return (this.left+this.right)/2;}

/// @brief Width (diameter) of the interval.
///
/// Defined as right − left.
/// Returns NaN for empty intervals.
///
/// @returns {number} Interval width or NaN if empty
Interval.prototype.width=function() {
    if(this.isEmpty()) return NaN;
    return this.right-this.left;}

/// @brief Magnitude of the interval.
///
/// Returns max(|inf|, |sup|).
/// Returns NaN for empty intervals.
///
/// @returns {number} Interval magnitude or NaN if empty
Interval.prototype.mag=function() {
    if(this.isEmpty()) return NaN;
	let [l,r]=this.toArray();
    return Math.max(Math.abs(l),Math.abs(r));}

/// @brief Mignitude of the interval.
///
/// Returns min(|inf|, |sup|).
/// Returns NaN for empty intervals.
///
/// @returns {number} Interval mignitude or NaN if empty
Interval.prototype.mig=function() {
    if(this.isEmpty()) return NaN;
	let [l,r]=this.toArray();
    return Math.min(Math.abs(l),Math.abs(r));}

/// @brief Membership or containment test.
///
/// If x is a number:
///   returns true if x ∈ [left, right].
///
/// If x is an Interval:
///   returns true if x is fully contained in this interval.
///
/// @param {number|Interval} x Value or interval to test
/// @returns {boolean} True if x is contained in the interval
Interval.prototype.in = function(x) {
    if (this.isNaI()) return false;
    if (this.isEmpty()) return false;
    if (x instanceof Interval) return Interval.subset(x, this);
    if (typeof x !== "number" || Number.isNaN(x)) return false;
    const lo = this.inf(), hi = this.sup(), t = this.intervaltype();
    const leftClosed = (t === Interval._CLOSED || t === Interval._RIGHT_OPEN);
    const rightClosed = (t === Interval._CLOSED || t === Interval._LEFT_OPEN);
    return (leftClosed ? lo <= x : lo < x) && (rightClosed ? x <= hi : x < hi);
};


/// @brief JavaScript numeric coercion.
/// 
/// Returns the lower bound as a representative value.
/// For NaI or empty intervals, returns NaN.
/// 
/// @returns {number} Lower bound or NaN
Interval.prototype.valueOf = function () {
    if (this.isNaI() || this.isEmpty())
        return NaN;
    return this.left;
}

/// @brief Get or set the interval endpoint type.
///
/// When called without arguments, returns the current interval type.
/// When called with a parameter, sets the interval type.
///
/// Interval types encode open/closed endpoint combinations and EMPTY.
///
/// @param {number} [t] Optional interval type
/// @returns {number} Current interval type
// Get/Set of interval type
Interval.prototype.intervaltype=function(t) {
    if(t!=undefined)
        this.type=t;
    return this.type;
}

/// @brief Get or set the interval decoration.
///
/// When called with a value, sets the decoration.
/// When called without arguments, returns the current decoration.
///
/// If the decoration is Interval._COMPUTE, the decoration is recomputed
/// based on the interval bounds and type using IEEE1788-style rules:
/// - EMPTY → TRV
/// - bounded → COM
/// - NaN bounds → ILL
/// - unbounded → DAC
///
/// @param {number} [d] Optional decoration value
/// @returns {number} Current interval decoration
// Get/Set of interval type
Interval.prototype.intervaldecoration=function(d) {
    if(d!=undefined)
        this.decoration=d;
    if(this.decoration==Interval._COMPUTE)
        { // Compute the decoration type
            if (this.type == Interval._EMPTY)
                this.decoration = Interval._TRV;
            else if (Number.isFinite(this.left) && Number.isFinite(this.right))
                this.decoration = Interval._COM; // is bounded
            else if( Number.isNaN(this.left)||Number.isNaN(this.right))
                this.decoration=Interval._ILL;	// ill formed e.g. one or both intervals is NAN
            else this.decoration = Interval._DAC;	// Must be unbounded, but otherwise good
        }
    return this.decoration;
}

/// @brief Get or set the left endpoint of the interval.
///
/// When called with an argument, sets the left endpoint.
/// If the right endpoint is undefined, it is also set to the same value
/// (creating a singleton interval).
///
/// @param {number} [x] Optional new left endpoint
/// @returns {number} Left endpoint
Interval.prototype.leftinterval=function() { 
	if(arguments.length>=1)
		{this.left=Number(arguments[0]); 
		if(this.left!=undefined&&this.right==undefined)
			this.right=Number(arguments[0]);}
	return this.left; }

/// @brief Get or set the right endpoint of the interval.
///
/// When called with an argument, sets the right endpoint.
/// If the left endpoint is undefined, it is also set to the same value
/// (creating a singleton interval).
///
/// @param {number} [x] Optional new right endpoint
/// @returns {number} Right endpoint
Interval.prototype.rightinterval=function() {
	if(arguments.length>=1)
		{this.right=Number(arguments[0]);
		if(this.right!=undefined&&this.left==undefined)
			this.left=Number(arguments[0]);
		}
	return this.right; }

/// @brief Return the infimum of the interval.
/// 
/// For empty intervals, returns +∞.
/// 
/// @returns {number} Infimum
Interval.prototype.inf=function() { // Return the infirnum of the interval
    if(this.isEmpty())
        return Number.POSITIVE_INFINITY;
    return Math.min(this.left,this.right);
}

/// @brief Return the supremum of the interval.
/// 
/// For empty intervals, returns -∞.
/// 
/// @returns {number} Supremum
Interval.prototype.sup=function() { // return the suprenum of the interval
    if(this.isEmpty())
        return Number.NEGATIVE_INFINITY;
    return Math.max(this.left,this.right);
}

/// @brief Convert interval to numeric bounds [inf, sup].
/// 
/// @returns {number[]} Array [inf, sup]
Interval.prototype.toArray=function() { // Return the proper interval as an array of[left,right]
    return [this.inf(),this.sup()];   // Return the proper set 
}

/// @brief Compute the resulting interval type from two operand types.
///
/// Rules:
/// - If both types are equal, return that type.
/// - If one operand is OPEN, the result is OPEN.
/// - Otherwise OPEN prevails.
///
/// Used internally to determine endpoint openness
/// in arithmetic and set operations.
///
/// @param {number} a Interval type of first operand
/// @param {number} b Interval type of second operand
/// @returns {number} Resulting interval type
Interval._ComputeIntervalType=function(a,b)
{
    if (a == b) return a;		// return the same interval types as either of the operand
	if (a == 1) return b;	    // Since open prevails return b interval_type
	if (b == 1)	return a;	    // Since open prevails return a interval type
	return Interval._OPEN;		// Otherwise the interval is open
}

////////////////////////////////////////////////////////////////////////
//
// toString prototype functions
//      toString()
//      toFixed()
//      toExponential()
//      toPrecision()
//      StringDecoration()
//      toStringShort()
//
////////////////////////////////////////////////////////////////////////

/// @brief Convert interval to a string representation.
///
/// Format:
///   - "[a,b]" or "(a,b)" depending on endpoint openness
///   - Empty interval is rendered as "[∅]"
///
/// If an argument is provided, it is forwarded to Number.toString()
/// for both endpoints.
///
/// @param {number} [radix] Optional radix forwarded to Number.toString()
/// @returns {string} String representation of the interval
Interval.prototype.toString=function()
	{
    if(this.isNaI()) return "[NaI]";
    if(this.isEmpty()) return "[\u2205]";
    let leftbracket=this.intervaltype()==1||this.intervaltype()==3?"[":"(";
    let rightbracket=this.intervaltype()==1||this.intervaltype()==2?"]":")";
    
    if(arguments.length<1) 
		return leftbracket+this.left.toString()+","+this.right.toString()+rightbracket;
	  else 
		return leftbracket+this.left.toString(arguments[0])+","+this.right.toString(arguments[0])+rightbracket;							
	   }

/// @brief Convert interval to a fixed-point string representation.
///
/// Format:
///   - "[a,b]" or "(a,b)" depending on endpoint openness
///   - Empty interval is rendered as "[∅]"
///
/// If an argument is provided, it is forwarded to Number.toFixed()
/// for both endpoints.
///
/// @param {number} [digits] Number of digits after the decimal point
/// @returns {string} Fixed-point string representation of the interval
Interval.prototype.toFixed=function()
	{
    if(this.isNaI()) return "[NaI]";
    if(this.isEmpty()) return "[\u2205]";
    let leftbracket=this.intervaltype()==1||this.intervaltype()==3?"[":"(";
    let rightbracket=this.intervaltype()==1||this.intervaltype()==2?"]":")";
   
    if(arguments.length<1) 
        return leftbracket+this.left.toFixed()+","+this.right.toFixed()+rightbracket;
	else return leftbracket+this.left.toFixed(arguments[0])+","+this.right.toFixed(arguments[0])+rightbracket;
	}

/// @brief Convert interval to exponential notation.
///
/// Format:
///   - "[a,b]" or "(a,b)" depending on endpoint openness
///   - Empty interval is rendered as "[∅]"
///
/// If an argument is provided, it is forwarded to Number.toExponential()
/// for both endpoints.
///
/// @param {number} [fractionDigits] Number of digits after the decimal point
/// @returns {string} Exponential string representation of the interval
Interval.prototype.toExponential=function()
	{
    if(this.isNaI()) return "[NaI]";
    if(this.isEmpty()) return "[\u2205]";
    let leftbracket=this.intervaltype()==1||this.intervaltype()==3?"[":"(";
    let rightbracket=this.intervaltype()==1||this.intervaltype()==2?"]":")";
    
    if(arguments.length<1) 
        return leftbracket+this.left.toExponential()+","+this.right.toExponential()+rightbracket;
	else return leftbracket+this.left.toExponential(arguments[0])+","+this.right.toExponential(Number(arguments[0]))+rightbracket;
	}

/// @brief Convert interval to a precision-based string representation.
///
/// Format:
///   - "[a,b]" or "(a,b)" depending on endpoint openness
///   - Empty interval is rendered as "[∅]"
///
/// If an argument is provided, it is forwarded to Number.toPrecision()
/// for both endpoints.
///
/// @param {number} [precision] Number of significant digits
/// @returns {string} Precision-based string representation of the interval
Interval.prototype.toPrecision=function()
	{
    if(this.isNaI()) return "[NaI]";
    if(this.isEmpty()) return "[\u2205]";
    let leftbracket=this.intervaltype()==1||this.intervaltype()==3?"[":"(";
    let rightbracket=this.intervaltype()==1||this.intervaltype()==2?"]":")";
    
    if(arguments.length<1) 
        return leftbracket+this.left.toPrecision()+","+this.right.toPrecision()+rightbracket;
	else return leftbracket+this.left.toPrecision(arguments[0])+","+this.right.toPrecision(arguments[0])+rightbracket;
	}

/// @brief Short string representation of an interval.
///
/// Special cases:
/// - If the interval is empty, returns "[∅]".
/// - If one endpoint is zero, returns the non-zero endpoint as a scalar string.
/// - Otherwise returns a compact "[a,b]" or "(a,b)" representation.
///
/// This method is intended for compact display, not round-tripping.
///
/// @returns {string} Short string representation
Interval.prototype.toStringShort=function() {
    if(this.isNaI()) return "[NaI]";
    if(this.isEmpty()) return "[\u2205]";
    let leftbracket=this.intervaltype()==1||this.intervaltype()==3?"[":"(";
    let rightbracket=this.intervaltype()==1||this.intervaltype()==2?"]":")";
    
    if(this.right==0)return this.left.toString(); 
	else if(this.left==0) return this.right.toString(); 
	else return leftbracket+this.left+","+this.right+rightbracket;
	}

/// @brief Return the interval decoration as a descriptive string.
///
/// Maps the internal decoration code to a human-readable label:
///   ILL – Ill formed, Not An Interval (NaI)
///   TRV – Trivial, no information
///   DEF – Defined and non-empty
///   DAC – Defined, continuous and non-empty
///   COM – Common, bounded and non-empty
///
/// @returns {string} Decoration description
// Return the decoration as a string
Interval.prototype.decorationToString=function() {
    let t=this.intervaldecoration();
    switch(t)
        {
            case Interval._ILL: return "ILL: Ill formed, Not An Interval (NAI)"; break;
            case Interval._TRV: return "TRV: Trivial, no Information"; break;
            case Interval._DEF: return "DEF: Defined and non Empty"; break;
            case Interval._DAC: return "DAC: Defined, Continuous and non Empty"; break;
            case Interval._COM: return "COM: Common, Bounded and non Empty"; break;
            default:            return "Unknown Decoration"; break;        
        }
}

/////////////////////////////////////////////////////////////////////////////
//
// is... methods
//      isEmpty()
//      isEntire()
//      isPoint()
//      isProper()
//      isImproper()
//      isNaI()
//
////////////////////////////////////////////////////////////////////////////

// isEmpty()
/// @brief Test whether the interval is empty (∅).
/// 
/// NaI is explicitly NOT considered empty.
/// Open singleton intervals are empty.
/// 
/// @returns {boolean} True if empty
Interval.prototype.isEmpty = function () {
    // NaI is not an empty interval
    if (this.isNaI()) 
        return false;
    // Explicit EMPTY type
    if (this.intervaltype() === Interval._EMPTY)
        return true;
    // Defensive: invalid numeric bounds imply NaI, not empty
    if (!Number.isFinite(this.left) || !Number.isFinite(this.right))
        return false;
    // Proper empty check
   // if (this.left > this.right)
   //     return true;
    // An interval with identical bounds and an open end is empty
    if (this.left === this.right && this.intervaltype() !== Interval._CLOSED)
        return true;
    return false;
};

/// @brief Test whether the interval represents the entire real line.
/// 
/// @returns {boolean} True if [-∞,+∞]
// isEntire()
Interval.prototype.isEntire=function() {
    if(this.left==Number.NEGATIVE_INFINITY&&this.right==Number.POSITIVE_INFINITY)
        return true;
    return false;
    
	if(this.left==undefined||this.right==undefined) return true;
	if(Number.isNaN(this.left)||Number.isNaN(this.right)) return true;
    if(this.isPoint()&&(this.left!=0||this.right!=0)) return true;
	return false;
	}

/// @brief Test whether the interval represents a single point.
/// 
/// @returns {boolean} True if left == right
// isPoint()
Interval.prototype.isPoint=function() {
    if(this.isEmpty()) return false;   // 02.05: the empty interval is not a point
    if(!Number.isNaN(this.left)&&!Number.isNaN(this.right))
        if(this.left==this.right) return true;
    return false;
}

/// @brief Test whether the interval is proper (inf ≤ sup).
/// 
/// @returns {boolean} True if proper
// test for proper interval low<=high
Interval.prototype.isProper=function() {
    if(!Number.isNaN(this.left)&&!Number.isNaN(this.right))
        if(this.left<=this.right) return true;
    return false;
}

/// @brief Test whether the interval is improper (inf > sup).
/// 
/// @returns {boolean} True if improper
// Test for improper interval low>high
Interval.prototype.isImproper=function() {
    return !this.isProper();
}

/// @brief Test whether the interval is NaI (Not an Interval).
/// 
/// NaI is detected either by decoration ILL or NaN bounds.
/// 
/// @returns {boolean} True if NaI
// isNaI (Not an Interval)
Interval.prototype.isNaI = function () {
    // Explicit NaI representation
    if (this.decoration === Interval._ILL)
        return true;
    // NaI encoded as NaN bounds
    return Number.isNaN(this.left) && Number.isNaN(this.right);
};


/// @brief Immutable negation of the interval.
///
/// Returns the interval obtained by reflecting the bounds around zero:
///   neg([a,b]) = [-b, -a]
///
/// Behavior:
/// - If the interval is NaI, returns NaI.
/// - The original interval is not modified.
///
/// @returns {Interval} Negated interval
Interval.prototype.neg=function() {
    if (this.isNaI())
        return Interval.NaI();
    if (this.isEmpty())
        return new Interval();
    // The left end becomes the right end, so a left-open interval becomes right-open and vice versa
    const t = this.intervaltype();
    let result = new Interval(-this.right, -this.left);
    result.intervaltype(t === Interval._LEFT_OPEN ? Interval._RIGHT_OPEN : t === Interval._RIGHT_OPEN ? Interval._LEFT_OPEN : t);
    result.intervaldecoration(this.intervaldecoration());
    return result;
}

/// @brief Absolute value of an interval.
///
/// Computes an enclosure of |x| for all x in the interval.
///
/// Rules:
/// - If the interval is entirely non-negative, returns [a,b].
/// - If the interval is entirely non-positive, returns [-b,-a].
/// - If the interval spans zero, returns [0, max(-a,b)].
///
/// Behavior:
/// - If the interval is NaI, returns NaI.
/// - Interval type and decoration are preserved from the input interval.
///
/// @returns {Interval} Interval enclosure of |x|
// Immutable abs method
// if a>=0 in [a,b] then |[a,b]|==[a,b]
// if b<0 in [a,b] then |[a,b]|=[-b,-a]
// if a<0 & b>0 in [a,b] then |[a,b]|=[0,max(-a,b)] 
Interval.prototype.abs = function() {
    if (this.isNaI())
        return Interval.NaI();
    if (this.isEmpty())
        return new Interval();

    let [left, right] = this.toArray();
    const t = this.intervaltype();
    const leftOpen = (t === Interval._LEFT_OPEN || t === Interval._OPEN);
    const rightOpen = (t === Interval._RIGHT_OPEN || t === Interval._OPEN);
    let lo, hi, loOpen, hiOpen;
    if (left >= 0) {            // entirely non-negative
        lo = left; hi = right; loOpen = leftOpen; hiOpen = rightOpen;
    } else if (right <= 0) {    // entirely non-positive: the ends swap
        lo = -right; hi = -left; loOpen = rightOpen; hiOpen = leftOpen;
    } else {                    // spans zero: 0 is always included
        lo = 0; loOpen = false;
        if (-left > right) { hi = -left; hiOpen = leftOpen; }
        else if (right > -left) { hi = right; hiOpen = rightOpen; }
        else { hi = right; hiOpen = leftOpen && rightOpen; }
    }
    let result = new Interval(lo, hi, (loOpen ? "(" : "[") + (hiOpen ? ")" : "]"));
    result.intervaldecoration(this.intervaldecoration());
    return result;
};

/// @brief Test whether an interval is empty (static form).
///
/// Convenience wrapper for x.isEmpty().
///
/// @param {Interval} x Interval to test
/// @returns {boolean} True if x is empty
Interval.isEmpty=function(x){return x.isEmpty();}

/// @brief Test whether an interval is the entire real line (static form).
///
/// Convenience wrapper for x.isEntire().
///
/// @param {Interval} x Interval to test
/// @returns {boolean} True if x represents the entire real line
Interval.isEntire=function(x) {return x.isEntire();}


/// @brief Convert an interval to a closed interval.
///
/// Returns a closed interval [a,b] that is guaranteed to be a subset
/// of the original interval.
///
/// Endpoint handling:
/// - Left-open endpoints are shifted upward using Interval.succ().
/// - Right-open endpoints are shifted downward using Interval.pred().
///
/// If the input interval is already closed, it is returned unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Closed interval contained in x
Interval.toClose=function(x)
	{
    x = Interval._arg(x);
    if (x.isNaI() || x.isEmpty()) return x;
    let type=x.intervaltype();
    if(type==Interval._CLOSED)
         return x;
    let left=x.leftinterval();
    if(type==Interval._LEFT_OPEN||type==Interval._OPEN) 
	   left=Interval.succ(left);
    let right=x.rightinterval();
	if(type==Interval._RIGHT_OPEN||type==Interval._OPEN)
        right=Interval.pred(right);
	return new Interval(left,right,"[]");
	}

/// @brief Convert an interval to an open interval.
///
/// Returns an open interval (a,b) that is guaranteed to contain
/// the original interval.
///
/// Endpoint handling:
/// - Closed left endpoints are shifted downward using Interval.pred().
/// - Closed right endpoints are shifted upward using Interval.succ().
///
/// If the input interval is already open, it is returned unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Open interval containing x
Interval.toOpen=function(x)
	{
    x = Interval._arg(x);
    if (x.isNaI() || x.isEmpty()) return x;
    let type=x.intervaltype();
    if(type==Interval._OPEN)
         return x;
    let left=x.leftinterval();
    if(type!=Interval._LEFT_OPEN&&type!=Interval._OPEN) 
	   left=Interval.pred(left);
    let right=x.rightinterval();
	if(type!=Interval._RIGHT_OPEN && type!=Interval._OPEN)
        right=Interval.succ(right);
	return new Interval(left,right,"()");
	}

////////////////////////////////////////////////////////////////////////
//
// Interval Arithmetic functions
//      Interval.add()
//      Interval.sub()
//      Interval.mul()
//      Interval.div()
//      Interval.mod()
//      Interval.abs()
//      Interval.sqrt()
//      Interval.sqr()
//
////////////////////////////////////////////////////////////////////////

/// @brief Interval addition a + b.
/// 
/// Implements outward rounding and decoration propagation.
/// 
/// @param {Interval} a
/// @param {Interval} b
/// @returns {Interval}
// add function
Interval.add=function(a,b) {
    a = Interval._arg(a); b = Interval._arg(b);
    if (a.isNaI() || b.isNaI())
        return Interval.NaI();
    // Handle EMPTY interval first
	if (a.isEmpty()) return a;
	if (b.isEmpty()) return b;
    let x = a.toArray(), y = b.toArray();
    let xleft = Interval._addRound(x[0], y[0], false);
    let xright = Interval._addRound(x[1], y[1], true);
    let result = new Interval(xleft, xright);
    // Compute interval type
    result.intervaltype(Interval._ComputeIntervalType(a.intervaltype(),b.intervaltype()));
    // Compute decoration: an unbounded result (overflow) is at most DAC
    let decoration = Math.min(a.intervaldecoration(), b.intervaldecoration());
    if (!Number.isFinite(xleft) || !Number.isFinite(xright))
        decoration = Math.min(decoration, Interval._DAC);
    result.intervaldecoration(decoration);
    return result;
	}

/// @brief Interval subtraction a − b.
/// 
/// @param {Interval} a
/// @param {Interval} b
/// @returns {Interval}
// Sub function
Interval.sub=function(a,b) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    return Interval.add(a,b.neg());}

/// @brief Interval multiplication a · b.
/// 
/// Uses exact error tracking via two-product.
/// 
/// @param {Interval} a
/// @param {Interval} b
/// @returns {Interval}
// mul function
Interval.mul=function(a,b) {
    a = Interval._arg(a); b = Interval._arg(b);
    if (a.isNaI() || b.isNaI())
        return Interval.NaI();
    // Handle EMPTY interval first
	if (a.isEmpty()) return a;
	if (b.isEmpty()) return b;
    // The bounds are the smallest and largest of the four endpoint products, rounded outward.
    // 0 times infinity is 0 here (IEEE 1788), so [0,1]*[1,inf] = [0,inf].
    const [a1, a2] = a.toArray(), [b1, b2] = b.toArray();
    const D = Interval._mulRound;
    let left = Math.min(D(a1, b1, false), D(a1, b2, false), D(a2, b1, false), D(a2, b2, false));
    let right = Math.max(D(a1, b1, true), D(a1, b2, true), D(a2, b1, true), D(a2, b2, true));
    // The result is closed: the ends swap with the signs, so an open end of a or b need not give an
    // open end of the product ([0,1]*(0,1] contains 0). A closed result is always a valid enclosure.
    let result = new Interval(left, right);
    // Set decoration: an unbounded result (overflow) is at most DAC
	let decoration = Math.min(a.intervaldecoration(), b.intervaldecoration());
    if (!Number.isFinite(left) || !Number.isFinite(right))
        decoration = Math.min(decoration, Interval._DAC);
    result.intervaldecoration(decoration);
    return result;
	}

/// @brief Interval division a / b.
/// 
/// If b spans zero, returns an unbounded interval
/// with decoration degraded to TRV.
/// 
/// @param {Interval} a
/// @param {Interval} b
/// @returns {Interval}
// div function
Interval.div=function(a,b) {
    a = Interval._arg(a); b = Interval._arg(b);
    if (a.isNaI() || b.isNaI())
        return Interval.NaI();
	if (a.isEmpty()) return a;
	if (b.isEmpty()) return b;

    const [a1, a2] = a.toArray(), [b1, b2] = b.toArray();
    // The result is closed, as for mul()
    let decoration = Math.min(a.intervaldecoration(), b.intervaldecoration());
    const NEG = Number.NEGATIVE_INFINITY, POS = Number.POSITIVE_INFINITY, Q = Interval._divRound;
    let left, right;
    if (b1 > 0 || b2 < 0) {
        // 0 is not in b: the bounds are among the four endpoint quotients (inf/inf corners carry no information)
        const lo = [Q(a1, b1, false), Q(a1, b2, false), Q(a2, b1, false), Q(a2, b2, false)].filter(v => !Number.isNaN(v));
        const hi = [Q(a1, b1, true), Q(a1, b2, true), Q(a2, b1, true), Q(a2, b2, true)].filter(v => !Number.isNaN(v));
        left = Math.min(...lo); right = Math.max(...hi);
    } else {
        // 0 is in b: the division is not defined everywhere (TRV). IEEE 1788 cases:
        decoration = Math.min(decoration, Interval._TRV);
        if (b1 === 0 && b2 === 0) {                        // x/[0,0] is empty
            let e = new Interval();
            e.intervaldecoration(Interval._TRV);
            return e;
        }
        if (a1 <= 0 && a2 >= 0) { left = NEG; right = POS; }
        else if (a2 < 0) {
            if (b1 === 0) { left = NEG; right = Q(a2, b2, true); }
            else if (b2 === 0) { left = Q(a2, b1, false); right = POS; }
            else { left = NEG; right = POS; }              // two pieces, the hull is everything
        } else {                                           // a1 > 0
            if (b1 === 0) { left = Q(a1, b2, false); right = POS; }
            else if (b2 === 0) { left = NEG; right = Q(a1, b1, true); }
            else { left = NEG; right = POS; }
        }
    }
    let result = new Interval(left, right);
    if (!Number.isFinite(left) || !Number.isFinite(right))
        decoration = Math.min(decoration, Interval._DAC);
    result.intervaldecoration(decoration);
	return result;
}

//  do a % b function for intervals as 
// a-trunc(a/b)*b
 Interval.mod=function(a,b) {
    a = Interval._arg(a); b = Interval._arg(b);
    if (a.isNaI() || b.isNaI())
        return Interval.NaI();
    if (a.isEmpty() || b.isEmpty())
        return new Interval();

	let tc=Interval.div(a,b);
	tc=Interval(Math.trunc(tc.leftinterval()),Math.trunc(tc.rightinterval()));
	tc=Interval.sub(a,Interval.mul(tc,b));
	return new Interval(tc.leftinterval(),tc.rightinterval()); 
	}
// abs function
Interval.abs=function(a) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    return a.abs();
    }
// sqrt(a) function
Interval.sqrt=function(a) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (a.isNaI())
        return Interval.NaI();

    if(a.intervaltype()==0 || a.sup()<0) // Outside sqrt domain range
        return new Interval();// Return the EMPTY interval
   
    // Find leftinterval bound
    let leftadjust=Math.max(a.inf(),0);
    let left=Math.sqrt(leftadjust);
    let r=-Math.fma(left,left,-leftadjust);
    if (leftadjust > 0 && leftadjust < Interval._tiny) r = -1;   // the fma test is not reliable near underflow
  	if(!(Number.isFinite(left)||Number.isFinite(a.inf())))
        r=0; // When both are infinity
    if(r<0)
        left=Math.nextafter(left,Number.NEGATIVE_INFINITY);
    
    // Find right interval bound
    let rightadjust=Math.max(a.sup(),0);
    let right= Math.sqrt(rightadjust);
    if(!(Number.isFinite(right)||Number.isFinite(a.sup())))
        r=0; // when both are infinity
    else
       r=-Math.fma(right,right,-rightadjust);
    if (rightadjust > 0 && rightadjust < Interval._tiny) r = 1;  // the fma test is not reliable near underflow
    if(r>0)
        right=Math.nextafter(right,Number.POSITIVE_INFINITY);
 
    let result=new Interval(left,right);
    result.intervaldecoration(a.intervaldecoration());
    if(a.inf()<0)
        result.intervaldecoration(Interval._TRV);
    return result;
	}
// sqr(a) function a*a
Interval.sqr=function(a) {
    a = Interval._arg(a);
    if (a.isNaI())
        return Interval.NaI();
    if (a.isEmpty())
        return new Interval();// Return the EMPTY interval
    const [l, r] = a.toArray();
    const mig = (l <= 0 && r >= 0) ? 0 : Math.min(Math.abs(l), Math.abs(r));
    const mag = Math.max(Math.abs(l), Math.abs(r));
    // Rounded outward; the lower bound is 0 when the interval contains 0 (sqr([-3,-2]) = [4,9])
    const lo = mig === 0 ? 0 : Math.max(0, Interval._mulRound(mig, mig, false));
    const hi = Interval._mulRound(mag, mag, true);
    let result = new Interval(lo, hi);
    let decoration = a.intervaldecoration();
    if (!Number.isFinite(hi))
        decoration = Math.min(decoration, Interval._DAC);
    result.intervaldecoration(decoration);
    return result;
	}

///////////////////////////////////////////////////////////////////////////////
//
// Interval Comparison functions
//      Interval.equal()        ==
//      Interval.notequal()     !=
//      Interval.less()         <
//      Interval.lessequal()    <=
//      Interval.greater()      >
//      Interval.greaterequal() >=
//
///////////////////////////////////////////////////////////////////////////////

/// @brief Test exact interval equality (same bounds and same endpoint openness).
///
/// Returns true iff both intervals represent the same set and have identical
/// endpoint inclusivity flags.
///
/// Semantics used in this library:
/// - If either operand is NaI, returns false.
/// - Empty equals empty returns true.
/// - Empty equals non-empty returns false.
///
/// @param {Interval} a First interval
/// @param {Interval} b Second interval
/// @returns {boolean} True if intervals are exactly equal
// Comparison, subset, intersection and union
Interval.equal = function(a, b) {
    a = Interval._arg(a); b = Interval._arg(b);
    if (a.isNaI() || b.isNaI()) return false;
    if (a.isEmpty() && b.isEmpty()) return true;
    if (a.isEmpty() || b.isEmpty()) return false;
    // 02.05: compares the open/closed ends (leftInclusive/rightInclusive were never set, so [1,2] == (1,2))
    return a.inf() === b.inf() &&
           a.sup() === b.sup() &&
           a.intervaltype() === b.intervaltype();
}

/// @brief Test exact interval inequality (logical negation of Interval.equal()).
///
/// Semantics used in this library:
/// - If either operand is NaI, returns false (comparison is treated as undefined).
/// - Empty != empty returns false.
/// - Empty != non-empty returns true.
///
/// @param {Interval} a First interval
/// @param {Interval} b Second interval
/// @returns {boolean} True if intervals are not exactly equal
Interval.notequal = function(a, b) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI()) return false;  // “not defined” -> false
    if (a.isEmpty() && b.isEmpty()) return false;
    if (a.isEmpty() || b.isEmpty()) return true;
    return !Interval.equal(a, b);
}

/// @brief Strict weak ordering for intervals: a < b.
///
/// This is a total ordering used for sorting/ordering intervals, not a
/// set-theoretic "certainly less than" predicate.
/// Ordering is lexicographic:
///  1) Compare left endpoints (inf); if different, smaller inf is less.
///  2) If left endpoints equal, tie break by left openness:
///     closed-left is considered less than open-left at the same numeric value.
///  3) If still tied, compare right endpoints (sup); if different, smaller sup is less.
///  4) If right endpoints equal, tie break by right openness:
///     open-right is considered less than closed-right at the same numeric value.
///
/// Semantics used in this library:
/// - If either operand is NaI, returns false.
/// - If both are empty, returns false.
/// - If exactly one is empty, this implementation returns true (treats empty as minimal).
///   (Note: this is a design choice; document it if exposed to users.)
///
/// @param {Interval} a First interval
/// @param {Interval} b Second interval
/// @returns {boolean} True if a is ordered before b
Interval.less=function(a,b)
	{
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI()) return false;
    // Proper empty handling
    if (a.isEmpty() && b.isEmpty()) return false;
    if (a.isEmpty()) return true;
    if (b.isEmpty()) return false;

	// Helper function to compare left boundaries
	function isLeftLess(a, b)
	{
		if (a.inf() < b.inf()) return true;
		if (a.inf() > b.inf()) return false;
		// Handle inclusivity/exclusivity of left boundary
		let atype=a.intervaltype();
		let btype=b.intervaltype();
		if ((atype == Interval._CLOSED || atype == Interval._RIGHT_OPEN) && (btype == Interval._LEFT_OPEN || btype == Interval._OPEN)) 
            return false;
		if ((atype == Interval._OPEN || atype == Interval._LEFT_OPEN) && (btype == Interval._CLOSED || btype == Interval._RIGHT_OPEN)) 
            return true;
		return false;
	}

	// Helper function to compare right boundaries
	function isRightLess(a,b)
	{
		if (a.sup() < b.sup()) return true;
		if (a.sup() > b.sup()) return false;
		// Handle inclusivity/exclusivity of right boundary
		let atype=a.intervaltype();
		let btype=b.intervaltype();
		if ((atype == Interval._CLOSED || atype == Interval._LEFT_OPEN) && (btype == Interval._OPEN || btype == Interval._RIGHT_OPEN)) 
            return false;
		if ((atype == Interval._OPEN || atype == Interval._RIGHT_OPEN) && (btype == Interval._CLOSED || btype == Interval._LEFT_OPEN))
            return true;
		return false;
	}

	// Check if the left boundary of interval a is greater than that of b
	if (isLeftLess(a, b)) return true;
	// Check if the left boundary of interval b is greater than that of a
	if (isLeftLess(b, a)) return false;
	// If the left boundaries are equivalent, compare the right boundaries
	return isRightLess(a, b);
	}

/// @brief Non-strict ordering: a <= b.
///
/// Implemented as logical negation of Interval.greater(a,b).
///
/// @param {Interval} a First interval
/// @param {Interval} b Second interval
/// @returns {boolean} True if a is not greater than b under the library ordering
Interval.lessequal=function(a,b)
	{return !Interval.greater(a,b);
	}

/// @brief Strict weak ordering for intervals: a > b.
///
/// This is the companion to Interval.less() and uses the same lexicographic
/// ordering rules with open/closed endpoint tie breaks.
///
/// Semantics used in this library:
/// - If either operand is NaI, returns false.
/// - If both are empty, returns false.
/// - If exactly one is empty, this implementation returns true (treats empty as minimal).
///
/// @param {Interval} a First interval
/// @param {Interval} b Second interval
/// @returns {boolean} True if a is ordered after b
Interval.greater=function(a,b)
	{   
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI()) return false;
    // Proper empty handling
    if (a.isEmpty() && b.isEmpty()) return false;
    if (b.isEmpty()) return true;
    if (a.isEmpty()) return false;

	// Helper function to compare left boundaries
	function isLeftGreater(a,b) 
	{
		if (a.inf() > b.inf()) return true;
		if (a.inf() < b.inf()) return false;
		// Handle inclusivity/exclusivity of left boundary
		let atype=a.intervaltype();
		let btype=b.intervaltype();
		if (( atype == Interval._CLOSED || atype== Interval._RIGHT_OPEN ) && (btype == Interval._LEFT_OPEN|| btype==Interval._OPEN)) 
            return true;
		if ((atype == Interval._OPEN || atype == Interval._LEFT_OPEN) && (btype == Interval._CLOSED || btype==Interval._RIGHT_OPEN)) 
            return false;
		return false;
	}
	// Helper function to compare right boundaries
	function isRightGreater(a,b) 
	{
		if (a.sup() > b.sup()) return true;
		if (a.sup() < b.sup()) return false;
		// Handle inclusivity/exclusivity of right boundary
		let atype=a.intervaltype();
		let btype=b.intervaltype();
		if ((atype == Interval._CLOSED || atype==Interval._LEFT_OPEN) && (btype == Interval._OPEN||btype==Interval._RIGHT_OPEN)) 
            return true;
		if ((atype == Interval._OPEN || atype==Interval._RIGHT_OPEN) && (btype == Interval._CLOSED||btype==Interval._LEFT_OPEN)) 
            return false;
		return false;
	}

	// Check if the left boundary of interval a is greater than that of b
	if (isLeftGreater(a, b)) return true;
	// Check if the left boundary of interval b is greater than that of a
	if (isLeftGreater(b, a)) return false;
	// If the left boundaries are equivalent, compare the right boundaries
	return isRightGreater(a, b);
	}

/// @brief Non-strict ordering: a >= b.
///
/// Implemented as logical negation of Interval.less(a,b).
///
/// @param {Interval} a First interval
/// @param {Interval} b Second interval
/// @returns {boolean} True if a is not less than b under the library ordering
Interval.greaterequal=function(a,b)
	{
    return !Interval.less(a,b);
	}


///////////////////////////////////////////////////////////////////////////////
//
// Interval related unctions
//      Interval.subset()
//      Interval.interior()
//      Interval.precedes()
//      Interval.intersection
//      Interval.union()
//      Interval.hull()
//
///////////////////////////////////////////////////////////////////////////////

/// @brief Test whether interval a is a subset of interval b.
/// 
/// ∅ is a subset of every interval.
/// 
/// @param {Interval} a
/// @param {Interval} b
/// @returns {boolean}
Interval.subset = function(a, b) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI()) return false;
    if (a.isEmpty()) return true;     // empty set is subset of any set
    if (b.isEmpty()) return false;
    // a ⊆ b iff left_b <= left_a and right_a <= right_b with endpoint rules
    return leftIsLessOrEqual(b, a) && rightIsLessOrEqual(a, b);
}

/// @brief Test whether interval a is strictly interior to b.
/// 
/// @param {Interval} a
/// @param {Interval} b
/// @returns {boolean}
Interval.interior = function(a, b) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI()) return false;
    if (a.isEmpty()) return true;     // empty is interior of any
    if (b.isEmpty()) return false;
    // strict on both ends for interior
    return leftIsLess(b, a) && rightIsLess(a, b);
}

/// @brief Test whether interval a precedes interval b.
/// 
/// a precedes b if sup(a) < inf(b), respecting open/closed endpoints.
/// 
/// @param {Interval} a
/// @param {Interval} b
/// @returns {boolean}
Interval.precedes = function(a, b) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI()) return false;
    if (a.isEmpty() || b.isEmpty()) return false;
    // strict separation
    if (a.sup() < b.inf()) return true;
    if (a.sup() > b.inf()) return false;
    // equal numeric: precedes only if at least one endpoint is open at that junction
    const aRightClosed = (a.intervaltype() === Interval._CLOSED || a.intervaltype() === Interval._LEFT_OPEN);
    const bLeftClosed  = (b.intervaltype() === Interval._CLOSED || b.intervaltype() === Interval._RIGHT_OPEN);
    return !(aRightClosed && bLeftClosed);
}
 
/// @brief Compute the intersection of two intervals.
/// 
/// If disjoint, returns the empty interval.
/// NaI propagates.
/// 
/// @param {Interval} a
/// @param {Interval} b
/// @returns {Interval}
Interval.intersection = function(a, b) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI()) return Interval.NaI();
    if (a.isEmpty()) return a;
    if (b.isEmpty()) return b;

    // Compute numeric endpoints
    const li = Math.max(a.inf(), b.inf());
    const ri = Math.min(a.sup(), b.sup());

    // Empty by numeric separation
    if (li > ri) return Interval.empty();

    // Determine endpoint inclusivity for intersection
    // Left endpoint comes from whichever interval attains li
    let leftOpen = false;
    if (a.inf() === li) leftOpen = leftOpen || (a.intervaltype() === Interval._LEFT_OPEN || a.intervaltype() === Interval._OPEN);
    if (b.inf() === li) leftOpen = leftOpen || (b.intervaltype() === Interval._LEFT_OPEN || b.intervaltype() === Interval._OPEN);

    // Right endpoint comes from whichever interval attains ri
    let rightOpen = false;
    if (a.sup() === ri) rightOpen = rightOpen || (a.intervaltype() === Interval._RIGHT_OPEN || a.intervaltype() === Interval._OPEN);
    if (b.sup() === ri) rightOpen = rightOpen || (b.intervaltype() === Interval._RIGHT_OPEN || b.intervaltype() === Interval._OPEN);

    const pattern = (leftOpen ? "(" : "[") + (rightOpen ? ")" : "]");
    let result = new Interval(li, ri, pattern);

    // Decoration: intersection is defined on both inputs, so min decoration
    result.intervaldecoration(Math.min(a.intervaldecoration(), b.intervaldecoration()));
    return result;
}

/// @brief Compute the union of two intervals.
/// 
/// Only defined if the result is connected.
/// Otherwise returns NaI.
/// 
/// @param {Interval} a
/// @param {Interval} b
/// @returns {Interval}
Interval.union = function(a, b) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI()) return Interval.NaI();
    if (a.isEmpty()) return b;
    if (b.isEmpty()) return a;
    // Check if union is connected
    if (a.sup() < b.inf() || b.sup() < a.inf())
        return Interval.NaI();   // disconnected → undefined
    // Union is an interval, return hull
    return Interval.hull(a, b);
}

/// @brief Compute the interval hull of two intervals.
/// 
/// The hull is the smallest interval enclosing both inputs,
/// regardless of connectedness.
/// 
/// Endpoint openness follows IEEE1788:
/// endpoints are open only if all contributors are open.
/// 
/// @param {Interval} a
/// @param {Interval} b
/// @returns {Interval}
Interval.hull = function (a, b) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    // NaI propagates
    if (a.isNaI() || b.isNaI()) return Interval.NaI();

    // Empty handling
    if (a.isEmpty()) return b;
    if (b.isEmpty()) return a;

    // Proper endpoints
    const l = Math.min(a.inf(), b.inf());
    const r = Math.max(a.sup(), b.sup());

    // Helper: is interval open on left/right?
    function isLeftOpen(x) {
        const t = x.intervaltype();
        return (t === Interval._LEFT_OPEN || t === Interval._OPEN);
    }
    function isRightOpen(x) {
        const t = x.intervaltype();
        return (t === Interval._RIGHT_OPEN || t === Interval._OPEN);
    }

    // For hull:
    // - left endpoint is open only if every interval that attains l is left-open
    // - right endpoint is open only if every interval that attains r is right-open
    let leftOpen = true;
    if (a.inf() === l) leftOpen = leftOpen && isLeftOpen(a);
    if (b.inf() === l) leftOpen = leftOpen && isLeftOpen(b);

    let rightOpen = true;
    if (a.sup() === r) rightOpen = rightOpen && isRightOpen(a);
    if (b.sup() === r) rightOpen = rightOpen && isRightOpen(b);

    const pattern = (leftOpen ? "(" : "[") + (rightOpen ? ")" : "]");
    const result = new Interval(l, r, pattern);

    // Decoration: hull is defined if inputs are defined, propagate by min
    result.intervaldecoration(Math.min(a.intervaldecoration(), b.intervaldecoration()));
    return result;
}


///////////////////////////////////////////////////////////////////////////////
///
/// Transcendental interval functions
///
/// This section implements elementary transcendental functions on intervals,
/// producing outward-rounded enclosures of the exact mathematical result.
///
/// General conventions:
/// - If any input is NaI, the result is NaI.
/// - If the input interval is empty, the result is the empty interval.
/// - Outward rounding is applied using Interval.pred / Interval.succ where needed.
/// - Decorations are propagated from inputs and may be degraded when the
///   mathematical function is not defined on the full input domain.
///
/// Implemented functions:
///   exp, log, log10, pow
///   sin, cos, tan
///   asin, acos, atan, atan2
///   sinh, cosh, tanh
///   asinh, acosh, atanh
///
/// All functions assume arguments are given in radians where applicable.
///
/// IEEE 1788 intent:
/// Results enclose the exact range of the mathematical function over the
/// input interval and respect domain restrictions via NaI or decoration
/// degradation.
///
///////////////////////////////////////////////////////////////////////////////


//////////////////////////////////////////////////////////////////////////
//
//  Interval functions
//      Interval.exp()
//      Interval.log()
//      Interval.log10()
//      Interval.pow()
//   
//////////////////////////////////////////////////////////////////////////	

/// @brief Interval exponential exp(x).
/// 
/// Outward rounded enclosure with decoration propagation.
/// 
/// @param {Interval} x
/// @returns {Interval}
// exp(x) interval function
Interval.exp=function(x)
	{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
   	let [l,r]= x.toArray();
	// e^0 = 1 is exact, otherwise one ulp outward. exp(x) > 0, so the lower bound is at least 0.
	let leftexp  = (l == 0) ? 1 : Math.max(0, Interval._lo(Math.exp(l)));
	let rightexp = (r == 0) ? 1 : Interval._hi(Math.exp(r));
	let result=new Interval(leftexp, rightexp);
    // set the proper interval decoration
	let decoration = x.intervaldecoration();
    if (!Number.isFinite(rightexp))
		decoration = Math.min(decoration, Interval._DAC);
    result.intervaldecoration(decoration);
    return result;
	}

/// @brief Natural logarithm of an interval, result encloses log(x) for all x in the input interval.
///
/// Implements IEEE1788 style behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - If sup(x) <= 0, the function is undefined everywhere, returns NaI.
/// - If inf(x) <= 0 < sup(x), returns [-∞, log(sup(x))] with decoration degraded to TRV.
///
/// Outward rounding:
/// - Lower bound is rounded downward using Math.pred() unless it is a shortcut value.
/// - Upper bound is rounded upward using Math.succ() unless it is a shortcut value.
///
/// Decoration:
/// - Starts from x.decoration.
/// - If x crosses the domain boundary (inf(x) < 0), decoration is degraded to TRV.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of log(x)
// log(x) interval function
Interval.log=function(x) {
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    let [l,r]=x.toArray();
	// IEEE 1788: outside the domain x > 0 the result is the empty interval (decoration TRV)
	if (r <= 0) {
        let e = new Interval();
        e.intervaldecoration(Interval._TRV);
		return e;
    }
	// log(1) = 0 is exact, otherwise one ulp outward; l <= 0 gives -Infinity
	let lower = (l <= 0) ? Number.NEGATIVE_INFINITY : (l == 1) ? 0 : Interval._lo(Math.log(l));
	let upper = (r == 1) ? 0 : Interval._hi(Math.log(r));
	let result=new Interval(lower, upper);
    // set the proper interval decoration: TRV when part of x is outside the domain (also x = 0)
	let decoration = x.intervaldecoration();
	if (l <= 0)
		decoration = Math.min(decoration, Interval._TRV);
    else if (!Number.isFinite(upper))
		decoration = Math.min(decoration, Interval._DAC);
    result.intervaldecoration(decoration);
    return result;
	}

/// @brief Base 10 logarithm of an interval, result encloses log10(x) for all x in the input interval.
///
/// Implements IEEE1788 style behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - If sup(x) <= 0, the function is undefined everywhere, returns NaI.
/// - If inf(x) <= 0 < sup(x), returns [-∞, log10(sup(x))] with decoration degraded to TRV.
///
/// Outward rounding:
/// - Lower bound is rounded downward using Math.pred() unless it is a shortcut value.
/// - Upper bound is rounded upward using Math.succ() unless it is a shortcut value.
///
/// Decoration:
/// - Starts from x.decoration.
/// - If x crosses the domain boundary (inf(x) < 0), decoration is degraded to TRV.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of log10(x)
// log10(x) interval function
Interval.log10=function(x) {
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    let [l,r]=x.toArray();
	// IEEE 1788: outside the domain x > 0 the result is the empty interval (decoration TRV)
	if (r <= 0) {
        let e = new Interval();
        e.intervaldecoration(Interval._TRV);
		return e;
    }
	// log(1) = 0 is exact, otherwise one ulp outward; l <= 0 gives -Infinity
	let lower = (l <= 0) ? Number.NEGATIVE_INFINITY : (l == 1) ? 0 : Interval._lo(Math.log10(l));
	let upper = (r == 1) ? 0 : Interval._hi(Math.log10(r));
	let result=new Interval(lower, upper);
    // set the proper interval decoration: TRV when part of x is outside the domain (also x = 0)
	let decoration = x.intervaldecoration();
	if (l <= 0)
		decoration = Math.min(decoration, Interval._TRV);
    else if (!Number.isFinite(upper))
		decoration = Math.min(decoration, Interval._DAC);
    result.intervaldecoration(decoration);
    return result;
	}

/// @brief Integer power x^k of an interval for an integer k (IEEE 1788 pown), rounded outward
///
/// Defined for every x when k >= 0 (pown(x,0) = 1); for k < 0 it is 1/x^|k|, which is not defined at 0.
/// @param {Interval} x
/// @param {number} k Integer exponent
/// @returns {Interval}
Interval._pown = function (x, k) {
    const [l, r] = x.toArray();
    if (k === 0) return new Interval(1);
    if (k < 0) return Interval.div(new Interval(1), Interval._pown(x, -k));
    const P = Interval._ipowRound;
    let lo, hi;
    if (k % 2 === 1) {      // odd: increasing
        lo = l >= 0 ? P(l, k, false) : -P(-l, k, true);
        hi = r >= 0 ? P(r, k, true) : -P(-r, k, false);
    } else {                // even: smallest at the point closest to 0
        const mig = (l <= 0 && r >= 0) ? 0 : Math.min(Math.abs(l), Math.abs(r));
        const mag = Math.max(Math.abs(l), Math.abs(r));
        lo = mig === 0 ? 0 : P(mig, k, false);
        hi = P(mag, k, true);
    }
    return new Interval(lo, hi);
};

/// @brief Power function for intervals: computes an enclosure of x^y.
///
/// Behavior:
/// - If x or y is NaI, returns NaI. If x or y is empty, returns the empty interval.
/// - If y holds only integers (at most 65 of them), x^k is computed exactly rounded outward for each
///   integer k, for any sign of x, and the hull is returned: pow([-2,3],2) = [0,9].
/// - Otherwise x^y = exp(y*log(x)), defined for x > 0 and for x = 0 when y > 0. The part of x outside
///   this domain is ignored and the decoration becomes TRV; when nothing is left the result is empty.
///
/// @param {Interval} x Base interval
/// @param {Interval} y Exponent interval
/// @returns {Interval} Interval enclosure of x^y
Interval.pow=function(x,y) {
    x = Interval._arg(x); y = Interval._arg(y);
    if (x.isNaI() || y.isNaI())
        return Interval.NaI();
    if (x.isEmpty() || y.isEmpty())
        return new Interval();// Return the EMPTY interval
    let decoration = Math.min(x.intervaldecoration(), y.intervaldecoration());
    const [yl, yh] = y.toArray();
    const isInt = v => Number.isFinite(v) && Math.floor(v) === v;
    let result;
    if (isInt(yl) && isInt(yh) && yh - yl <= 64) {
        // Integer exponents: exact integer powers for any sign of x
        for (let k = yl; k <= yh; ++k) {
            const p = Interval._pown(x, k);
            if (p.intervaldecoration() < decoration) decoration = p.intervaldecoration();
            if (p.isEmpty()) continue;
            result = result === undefined ? p : Interval.hull(result, p);
        }
        if (result === undefined) result = new Interval();
    } else {
        // x^y = exp(y*log(x)) on the domain x > 0, or x = 0 with y > 0
        const [xl, xh] = x.toArray();
        if (xh < 0 || (xh === 0 && yh <= 0)) {
            result = new Interval();
            result.intervaldecoration(Interval._TRV);
            return result;
        }
        if (xl < 0 || (xl <= 0 && yl <= 0))
            decoration = Math.min(decoration, Interval._TRV);
        const xp = new Interval(Math.max(xl, 0), xh);
        result = Interval.exp(Interval.mul(y, Interval.log(xp)));
        if (xh === 0) result = new Interval(0);                 // 0^y = 0 for y > 0
        else if (xl <= 0 && yl > 0) result = new Interval(0, result.sup());
    }
    if (!result.isEmpty() && (!Number.isFinite(result.inf()) || !Number.isFinite(result.sup())))
        decoration = Math.min(decoration, Interval._DAC);
    result.intervaldecoration(Math.min(decoration, result.isEmpty() ? Interval._TRV : decoration));
    return result;
 	}


//////////////////////////////////////////////////////////////////////////
//
// Trigonmetric Interval functions
//      Interval.sin()
//      Interval.cos()
//      Interval.tan()
//      Interval.asin()
//      Interval.acos()
//      Interval.atan()
//      Interval.atan2()
// 
//////////////////////////////////////////////////////////////////////////

/// @brief Sine of an interval, enclosure of sin(x) for all x in the input interval.
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - If width(x) >= 2π, returns [-1, 1] (full range).
/// - Otherwise evaluates sin at endpoints and checks whether π/2 and 3π/2 lie inside
///   the normalized interval to force max=1 and min=-1.
///
/// Outward rounding:
/// - Applies Interval.pred/Interval.succ to shrink risk of under-enclosure
///   (skips adjustment for exact sentinel values -1, 0, 1).
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval (radians)
/// @returns {Interval} Interval enclosure of sin(x)
Interval.sin=function(x)
{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    const [l, r] = x.toArray();
    const pi = Math.PI, twopi = 2 * Math.PI;
    let result;
    if (!(r - l < twopi)) result = new Interval(-1, 1);      // a full period (also for infinite bounds)
    else {
        // The endpoint values, one ulp outward (sin(0) = 0 is exact)
        const sl = Math.sin(l), sr = Math.sin(r);
        let lo = Math.min(l === 0 ? 0 : Interval._lo(sl), r === 0 ? 0 : Interval._lo(sr));
        let hi = Math.max(l === 0 ? 0 : Interval._hi(sl), r === 0 ? 0 : Interval._hi(sr));
        // The extremes inside: +1 at pi/2 + 2k*pi, -1 at -pi/2 + 2k*pi
        if (Interval._hits(l, r, 0.5 * pi, twopi)) hi = 1;
        if (Interval._hits(l, r, -0.5 * pi, twopi)) lo = -1;
        result = new Interval(Math.max(lo, -1), Math.min(hi, 1));
    }
    // set the proper interval decoration
	result.intervaldecoration(x.intervaldecoration());
    return result;
}

/// @brief Cosine of an interval, enclosure of cos(x) for all x in the input interval.
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - If width(x) >= 2π, returns [-1, 1] (full range).
/// - Otherwise evaluates cos at endpoints and checks whether 0 (or 2π) and π lie inside
///   the normalized interval to force max=1 and min=-1.
///
/// Outward rounding:
/// - Applies Interval.pred/Interval.succ to widen bounds
///   (skips adjustment for exact sentinel values -1, 0, 1).
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval (radians)
/// @returns {Interval} Interval enclosure of cos(x)
Interval.cos=function(x)
{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    const [l, r] = x.toArray();
    const pi = Math.PI, twopi = 2 * Math.PI;
    let result;
    if (!(r - l < twopi)) result = new Interval(-1, 1);      // a full period (also for infinite bounds)
    else {
        // The endpoint values, one ulp outward (cos(0) = 1 is exact)
        const cl = Math.cos(l), cr = Math.cos(r);
        let lo = Math.min(l === 0 ? 1 : Interval._lo(cl), r === 0 ? 1 : Interval._lo(cr));
        let hi = Math.max(l === 0 ? 1 : Interval._hi(cl), r === 0 ? 1 : Interval._hi(cr));
        // The extremes inside: +1 at 2k*pi, -1 at pi + 2k*pi
        if (Interval._hits(l, r, 0, twopi)) hi = 1;
        if (Interval._hits(l, r, pi, twopi)) lo = -1;
        result = new Interval(Math.max(lo, -1), Math.min(hi, 1));
    }
    // set the proper interval decoration
	result.intervaldecoration(x.intervaldecoration());
    return result;
}

/// @brief Tangent of an interval, enclosure of tan(x) for all x in the input interval.
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - If width(x) >= π or the interval crosses a vertical asymptote (π/2 + kπ),
///   returns (-∞, +∞).
/// - Otherwise evaluates tan at the endpoints and returns an enclosure based on min/max.
///
/// Outward rounding:
/// - Applies Interval.pred/Interval.succ to widen bounds.
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval (radians)
/// @returns {Interval} Interval enclosure of tan(x)
Interval.tan=function(x)
{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    const [l, r] = x.toArray();
    const pi = Math.PI;
    // A pole pi/2 + k*pi inside (or within a few ulps): the result is everything and tan is not
    // defined everywhere on x, so the decoration is TRV
    if (!(r - l < pi) || Interval._hits(l, r, 0.5 * pi, pi)) {
        let result = Interval.entire();
        result.intervaldecoration(Math.min(x.intervaldecoration(), Interval._TRV));
        return result;
    }
    // tan is increasing between poles: the endpoint values, one ulp outward (tan(0) = 0 is exact)
	let result = new Interval(l === 0 ? 0 : Interval._lo(Math.tan(l)), r === 0 ? 0 : Interval._hi(Math.tan(r)));
    // set the proper interval decoration
	result.intervaldecoration(x.intervaldecoration());
    return result;
}

/// @brief Arcsine of an interval, enclosure of asin(x) for all x in the input interval.
///
/// Domain:
/// - asin is defined for x in [-1, 1].
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - If x extends outside [-1,1], this implementation returns NaI
///   (treats the function as undefined for such inputs).
/// - Otherwise evaluates asin at endpoints and returns an enclosure.
///
/// Outward rounding:
/// - Always applies Interval.pred/Interval.succ to widen bounds.
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of asin(x)
Interval.asin=function(x)
{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    let [l, r] = x.toArray();
    let decoration = x.intervaldecoration();
    // IEEE 1788: only the part of x inside the domain [-1,1] counts; outside it the result is empty (TRV)
    if (r < -1 || l > 1) {
        let e = new Interval();
        e.intervaldecoration(Interval._TRV);
        return e;
    }
    if (l < -1 || r > 1) {
        decoration = Math.min(decoration, Interval._TRV);
        l = Math.max(l, -1); r = Math.min(r, 1);
    }
    // asin is increasing: the endpoint values, one ulp outward (asin(0) = 0 is exact)
    let result = new Interval(l === 0 ? 0 : Interval._lo(Math.asin(l)), r === 0 ? 0 : Interval._hi(Math.asin(r)));
    result.intervaldecoration(decoration);
    return result;
}

/// @brief Arccosine of an interval, enclosure of acos(x) for all x in the input interval.
///
/// Domain:
/// - acos is defined for x in [-1, 1].
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - If x extends outside [-1,1], this implementation returns NaI.
/// - Otherwise evaluates acos at endpoints and returns an enclosure.
///
/// Outward rounding:
/// - Always applies Interval.pred/Interval.succ to widen bounds.
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of acos(x)
Interval.acos=function(x)
{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    let [l, r] = x.toArray();
    let decoration = x.intervaldecoration();
    // IEEE 1788: only the part of x inside the domain [-1,1] counts; outside it the result is empty (TRV)
    if (r < -1 || l > 1) {
        let e = new Interval();
        e.intervaldecoration(Interval._TRV);
        return e;
    }
    if (l < -1 || r > 1) {
        decoration = Math.min(decoration, Interval._TRV);
        l = Math.max(l, -1); r = Math.min(r, 1);
    }
    // acos is decreasing: the endpoint values swap, one ulp outward (acos(1) = 0 is exact)
    let result = new Interval(r === 1 ? 0 : Math.max(0, Interval._lo(Math.acos(r))), l === 1 ? 0 : Interval._hi(Math.acos(l)));
    result.intervaldecoration(decoration);
    return result;
}

/// @brief Arctangent of an interval, enclosure of atan(x) for all x in the input interval.
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - Otherwise evaluates atan at endpoints and returns an enclosure.
/// - atan is monotone increasing, so endpoint evaluation is sufficient.
///
/// Outward rounding:
/// - Always applies Interval.pred/Interval.succ to widen bounds.
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of atan(x)
Interval.atan=function(x)
{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    const [l, r] = x.toArray();
    // atan is increasing: the endpoint values, one ulp outward (atan(0) = 0 is exact)
    let result = new Interval(l === 0 ? 0 : Interval._lo(Math.atan(l)), r === 0 ? 0 : Interval._hi(Math.atan(r)));
    // set the proper interval decoration
	result.intervaldecoration(x.intervaldecoration());
	return result;
}

/// @brief Two-argument arctangent atan2(y, x) for intervals.
///
/// Computes an enclosure of atan2(Y, X) for all Y in y and X in x, in the range [-pi, pi].
///
/// - If x or y is NaI, returns NaI. If x or y is empty, returns the empty interval.
/// - If the box x*y crosses the branch cut (some X < 0 and Y has values below and at or above 0),
///   the angles reach both -pi and pi, so the result is [-pi, pi].
/// - Otherwise the angle is continuous on the box and its extremes are at the corners.
/// - atan2(0,0) is not defined: when the box contains the origin the decoration is TRV.
///
/// @param {Interval} y Y interval
/// @param {Interval} x X interval
/// @returns {Interval} Interval enclosure of atan2(y, x)
Interval.atan2=function(y,x)
	{
    x = Interval._arg(x); y = Interval._arg(y);
    if (x.isNaI() || y.isNaI())
        return Interval.NaI();
    if (x.isEmpty() || y.isEmpty())
        return new Interval();
    const [x1, x2] = x.toArray(), [y1, y2] = y.toArray();
    const PIUP = Interval.PI.sup();
    let decoration = Math.min(x.intervaldecoration(), y.intervaldecoration());
    if (x1 <= 0 && x2 >= 0 && y1 <= 0 && y2 >= 0)
        decoration = Math.min(decoration, Interval._TRV);       // contains the origin
    let result;
    if (x1 < 0 && y1 < 0 && y2 >= 0)
        result = new Interval(-PIUP, PIUP);                     // crosses the branch cut
    else {
        // Math.atan2 can be off by more than one ulp, so the corners are widened by two
        const c = [Math.atan2(y1, x1), Math.atan2(y1, x2), Math.atan2(y2, x1), Math.atan2(y2, x2)];
        result = new Interval(Math.max(-PIUP, Interval._lo2(Math.min(...c))), Math.min(PIUP, Interval._hi2(Math.max(...c))));
    }
    result.intervaldecoration(decoration);
    return result;
	}

 
//////////////////////////////////////////////////////////////////////////
//
// Hyperbolic Interval functions
//      Interval.sinh()
//      Interval.cosh()
//      Interval.tanh()
//      Interval.asinh()
//      Interval.acosh()
//      Interval.atanh()
//
////////////////////////////////////////////////////////////////////////// 

/// @brief Hyperbolic sine of an interval, enclosure of sinh(x).
///
/// Implements sinh(x) using the identity:
///   sinh(x) = 0.5 * (exp(x) - 1 / exp(x))
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - Otherwise computes the enclosure via exp-based interval arithmetic.
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of sinh(x)
Interval.sinh=function(x)
	{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    const [l, r] = x.toArray();
    // sinh is increasing: the endpoint values, two ulps outward (sinh(0) = 0 is exact)
    let result = new Interval(l === 0 ? 0 : Interval._lo2(Math.sinh(l)), r === 0 ? 0 : Interval._hi2(Math.sinh(r)));
    let decoration = x.intervaldecoration();
    if (!Number.isFinite(result.inf()) || !Number.isFinite(result.sup()))
        decoration = Math.min(decoration, Interval._DAC);
	result.intervaldecoration(decoration);
    return result;
	}

/// @brief Hyperbolic cosine of an interval, enclosure of cosh(x).
///
/// Implements cosh(x) using the identity:
///   cosh(x) = 0.5 * (exp(x) + 1 / exp(x))
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - Otherwise computes the enclosure via exp-based interval arithmetic.
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of cosh(x)
Interval.cosh=function(x)
	{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    const [l, r] = x.toArray();
    // cosh is smallest at 0 (cosh(0) = 1) and grows with |x|: two ulps outward
    const mig = (l <= 0 && r >= 0) ? 0 : Math.min(Math.abs(l), Math.abs(r));
    const mag = Math.max(Math.abs(l), Math.abs(r));
    let result = new Interval(mig === 0 ? 1 : Math.max(1, Interval._lo2(Math.cosh(mig))), Interval._hi2(Math.cosh(mag)));
    let decoration = x.intervaldecoration();
    if (!Number.isFinite(result.sup()))
        decoration = Math.min(decoration, Interval._DAC);
	result.intervaldecoration(decoration);
    return result;
	}

/// @brief Hyperbolic tangent of an interval, enclosure of tanh(x).
///
/// Implements tanh(x) using the identity:
///   tanh(x) = (exp(x) - 1/exp(x)) / (exp(x) + 1/exp(x))
///           = (exp(x)^2 - 1) / (exp(x)^2 + 1)
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - Otherwise computes the enclosure using exp-based interval arithmetic.
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of tanh(x)
Interval.tanh=function(x)
	{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    const [l, r] = x.toArray();
    // tanh is increasing with values in [-1,1]: two ulps outward (tanh(0) = 0 is exact)
    let result = new Interval(l === 0 ? 0 : Math.max(-1, Interval._lo2(Math.tanh(l))), r === 0 ? 0 : Math.min(1, Interval._hi2(Math.tanh(r))));
	result.intervaldecoration(x.intervaldecoration());
    return result;
	}

/// @brief Inverse hyperbolic sine of an interval, enclosure of asinh(x).
///
/// Implements asinh(x) using the identity:
///   asinh(x) = ln(x + sqrt(x^2 + 1))
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - Otherwise computes the enclosure using log and sqrt interval operations.
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of asinh(x)
Interval.asinh=function(x)
	{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    const [l, r] = x.toArray();
    // asinh is increasing: the endpoint values, two ulps outward (asinh(0) = 0 is exact)
    let result = new Interval(l === 0 ? 0 : Interval._lo2(Math.asinh(l)), r === 0 ? 0 : Interval._hi2(Math.asinh(r)));
	result.intervaldecoration(x.intervaldecoration());
    return result;
	}

/// @brief Inverse hyperbolic cosine of an interval, enclosure of acosh(x).
///
/// Implements acosh(x) using the identity:
///   acosh(x) = ln(x + sqrt(x^2 - 1))
///
/// Domain:
/// - acosh(x) is defined for x >= 1.
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - If inf(x) < 1, returns NaI.
/// - Otherwise computes the enclosure using log and sqrt interval operations.
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of acosh(x)
Interval.acosh=function(x)
	{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    let [l, r] = x.toArray();
    let decoration = x.intervaldecoration();
    // IEEE 1788: the domain is [1,inf); outside it the result is empty (TRV)
    if (r < 1) {
        let e = new Interval();
        e.intervaldecoration(Interval._TRV);
        return e;
    }
    if (l < 1) { decoration = Math.min(decoration, Interval._TRV); l = 1; }
    // acosh is increasing: the endpoint values, two ulps outward (acosh(1) = 0 is exact)
    let result = new Interval(l === 1 ? 0 : Math.max(0, Interval._lo2(Math.acosh(l))), r === 1 ? 0 : Interval._hi2(Math.acosh(r)));
	result.intervaldecoration(decoration);
    return result;
	}

/// @brief Inverse hyperbolic tangent of an interval, enclosure of atanh(x).
///
/// Implements atanh(x) using the identity:
///   atanh(x) = 0.5 * ln((1 + x) / (1 - x))
///
/// Domain:
/// - atanh(x) is defined for -1 < x < 1.
///
/// Behavior:
/// - If x is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - If x intersects or touches -1 or 1, returns NaI.
/// - Otherwise computes the enclosure using log and division.
///
/// Decoration:
/// - Propagates x.decoration unchanged.
///
/// @param {Interval} x Input interval
/// @returns {Interval} Interval enclosure of atanh(x)
Interval.atanh=function(x)
	{
    x = Interval._arg(x);
    if (x.isNaI())
        return Interval.NaI();
    if (x.isEmpty())
        return new Interval();// Return the EMPTY interval
    const [l, r] = x.toArray();
    let decoration = x.intervaldecoration();
    // IEEE 1788: the domain is the open interval (-1,1); outside it the result is empty (TRV)
    if (r <= -1 || l >= 1) {
        let e = new Interval();
        e.intervaldecoration(Interval._TRV);
        return e;
    }
    if (l <= -1 || r >= 1) decoration = Math.min(decoration, Interval._TRV);
    // atanh is increasing and goes to -inf/+inf at -1/+1: two ulps outward (atanh(0) = 0 is exact)
    const lo = (l <= -1) ? Number.NEGATIVE_INFINITY : (l === 0 ? 0 : Interval._lo2(Math.atanh(l)));
    const hi = (r >= 1) ? Number.POSITIVE_INFINITY : (r === 0 ? 0 : Interval._hi2(Math.atanh(r)));
    let result = new Interval(lo, hi);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) decoration = Math.min(decoration, Interval._DAC);
	result.intervaldecoration(decoration);
    return result;
	}

//////////////////////////////////////////////////////////////////////////
//
//  Miscellaneous Interval Functions
//      parseInterval()
// 
//////////////////////////////////////////////////////////////////////////

/// @brief Parse a textual interval representation.
///
/// Supports (white space and the digit separators ' and _ are ignored):
///   - "0.1"                  a point; an inexact decimal gives the tightest enclosing interval
///   - "[0.1,0.2]", "(1e-3,2]" bounds with closed [ ] or open ( ) ends; "," or ";" between them
///   - "[1,]", "[,2]"         an omitted bound is infinite (IEEE 1788): [1,inf] and [-inf,2]
///   - "Infinity", "-inf"     infinite bounds
///   - "[empty]", "[]", "∅"   the empty interval; "[entire]" the real line; "[NaI]" Not an Interval
///
/// Decimal literals are interpreted as exact rationals
/// and converted to tight IEEE754 enclosures using nextafter.
/// A literal interval is COM when bounded and DAC when unbounded.
/// An open interval with equal bounds, such as "(1)", is empty.
/// Invalid input, or a lower bound above the upper bound, yields NaI.
///
/// @param {string} s Interval string
/// @returns {Interval}
function parseInterval(s){
    if (s instanceof Interval) return s;
    if (typeof s === "number") return new Interval(s);
    function decimalToRationalBigInt(s) {
      // Returns { sign: 1n|-1n, num: BigInt, den: BigInt }
      // representing sign * num/den, with num >= 0
      s = s.trim();
      let sign = 1n;
      if (s.startsWith("+")) s = s.slice(1);
      else if (s.startsWith("-")) { sign = -1n; s = s.slice(1); }

      // Handle NaN, Infinity quickly
      if (/^(nan)$/i.test(s)) return { sign: 1n, num: 0n, den: 0n }; // signal invalid
      if (/^(inf(inity)?)$/i.test(s)) return { sign, num: 1n, den: 0n }; // sign * infinity

      // Split exponent
      let [mant, expPart] = s.split(/[eE]/);
      let exp10 = expPart ? parseInt(expPart, 10) : 0;
      // Split decimal point
      let intPart = mant;
      let fracPart = "";
      const dot = mant.indexOf(".");
      if (dot >= 0) {
        intPart = mant.slice(0, dot);
        fracPart = mant.slice(dot + 1);
      }
      if (intPart === "") intPart = "0";

      // Digits only
      if (!/^\d+$/.test(intPart) || (fracPart && !/^\d+$/.test(fracPart)))
        return { sign: 1n, num: 0n, den: 0n }; // invalid

      const digits = (intPart + fracPart).replace(/^0+(?=\d)/, ""); // keep one digit if all zeros
      const scale = fracPart.length; // decimal digits after point
      let num = digits === "" ? 0n : BigInt(digits);
      let den = 10n ** BigInt(scale);
      // Apply base-10 exponent: num * 10^exp10 / den
      if (exp10 > 0) num *= 10n ** BigInt(exp10);
      else if (exp10 < 0) den *= 10n ** BigInt(-exp10);
      return { sign, num, den };
    }

    function doubleToRationalBigInt(x) {
      // Returns { sign: 1n|-1n, num: BigInt, den: BigInt }
      // representing sign * num/den exactly
      if (Number.isNaN(x)) return { sign: 1n, num: 0n, den: 0n };   // invalid
      if (!Number.isFinite(x)) return { sign: x < 0 ? -1n : 1n, num: 1n, den: 0n }; // infinity
      if (x === 0) return { sign: Object.is(x, -0) ? -1n : 1n, num: 0n, den: 1n };

      const buf = new ArrayBuffer(8);
      const dv = new DataView(buf);
      dv.setFloat64(0, x, false); // big endian
      const hi = BigInt(dv.getUint32(0, false));
      const lo = BigInt(dv.getUint32(4, false));
      const bits = (hi << 32n) | lo;
      const sign = ((bits >> 63n) & 1n) ? -1n : 1n;
      const exp  = Number((bits >> 52n) & 0x7FFn);
      const frac = bits & ((1n << 52n) - 1n);

      if (exp === 0) {
        // subnormal: value = frac * 2^(1-1075)
        return { sign, num: frac, den: 1n << 1074n };
      } else {
        // normal: (2^52 + frac) * 2^(exp-1075)
        const mant = (1n << 52n) | frac;
        const e2 = BigInt(exp - 1075);
        if (e2 >= 0n)
          return { sign, num: mant << e2, den: 1n };
        else
          return { sign, num: mant, den: 1n << (-e2) };
      }
    }

    function cmpSignedRational(a, b) {
      // returns -1 if a<b, 0 if equal, +1 if a>b
      // where a = a.sign*a.num/a.den, b similarly
      // den==0 signals infinity, den==0 and num==0 signals invalid
      if (a.den === 0n && a.num === 0n) return NaN;
      if (b.den === 0n && b.num === 0n) return NaN;

      // infinities
      if (a.den === 0n || b.den === 0n) {
        const av = a.den === 0n ? a.sign : 0n;
        const bv = b.den === 0n ? b.sign : 0n;
        if (a.den === 0n && b.den === 0n) return av < bv ? -1 : av > bv ? 1 : 0;
        return a.den === 0n ? (a.sign < 0n ? -1 : 1) : (b.sign < 0n ? 1 : -1);
      }
      // zeros of either sign are equal
      if (a.num === 0n && b.num === 0n) return 0;
      // handle sign
      const as = a.num === 0n ? 0 : (a.sign < 0n ? -1 : 1), bs = b.num === 0n ? 0 : (b.sign < 0n ? -1 : 1);
      if (as !== bs) return as < bs ? -1 : 1;
      // compare magnitudes: a.num/a.den ? b.num/b.den
      const left = a.num * b.den;
      const right = b.num * a.den;
      if (left === right) return 0;
      const mag = left < right ? -1 : 1;
      return as < 0 ? -mag : mag;
    }

    function parseDecimalEnclosingInterval(s) {
      // Infinite bounds
      if (/^[+-]?inf(inity)?$/i.test(s)) {
        const x = s[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
        return { kind: "Exact", lo: x, hi: x };
      }
      const x = parseFloat(s);
      if (Number.isNaN(x)) return { kind: "NaI" };
      const dec = decimalToRationalBigInt(s);
      if (dec.den === 0n && dec.num === 0n) return { kind: "NaI" }; // invalid decimal form
      if (!Number.isFinite(x))   // a decimal beyond the largest double: the bound lies between MAX_VALUE and infinity
        return x > 0 ? { kind: "Inexact", lo: Number.MAX_VALUE, hi: x } : { kind: "Inexact", lo: x, hi: -Number.MAX_VALUE };
      const dbl = doubleToRationalBigInt(x);
      // Compare intended decimal to the exact value of the parsed double
      const c = cmpSignedRational(dec, dbl);
      if (c === 0) return { kind: "Exact", lo: x, hi: x };
      // Not exact: x is either below or above the intended decimal
      if (c > 0) return { kind: "Inexact", lo: x, hi: Math.nextafter(x, Number.POSITIVE_INFINITY) };
      return { kind: "Inexact", lo: Math.nextafter(x, Number.NEGATIVE_INFINITY), hi: x };
    }

	s = String(s).replace(/[\s'_]+/g,"");  // Remove all white spaces and ' or _ separators from input string
    const low = s.toLowerCase();
    if (low === "[nai]" || low === "nai") return Interval.NaI();
    if (low === "" || low === "[]" || low === "[empty]" || low === "empty" || low === "\u2205" || low === "[\u2205]") return new Interval();
    if (low === "[entire]" || low === "entire") return Interval.entire();
    // [ or ( , lower bound, optional "," or ";" and upper bound, ] or )
    const NUM = "[+-]?(?:(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?|inf(?:inity)?)";
    const m = new RegExp("^([\\[\\(]?)(" + NUM + ")?(?:([,;])(" + NUM + ")?)?([\\]\\)]?)$", "i").exec(s);
    if (!m) return Interval.NaI();
    const pattern = (m[1] === "" ? "[" : m[1]) + (m[5] === "" ? "]" : m[5]);
    const ls = m[2], hs = m[4], hasSep = m[3] !== undefined;
    if (!hasSep) {
        // A single number: a point (or the tightest interval around an inexact decimal)
        if (ls === undefined) return Interval.NaI();
        if (pattern !== "[]") return new Interval();           // "(1)" is an open singleton: empty
        const enc = parseDecimalEnclosingInterval(ls);
        if (enc.kind === "NaI" || !Number.isFinite(enc.lo) && enc.lo === enc.hi) return Interval.NaI();
        return new Interval(enc.lo, enc.hi, "[]");
    }
    // Two bounds; an omitted bound is infinite
    const loE = ls === undefined ? { kind: "Exact", lo: Number.NEGATIVE_INFINITY } : parseDecimalEnclosingInterval(ls);
    const hiE = hs === undefined ? { kind: "Exact", hi: Number.POSITIVE_INFINITY } : parseDecimalEnclosingInterval(hs);
    if (loE.kind === "NaI" || hiE.kind === "NaI") return Interval.NaI();
    const lo = loE.lo;     // outward on the low side
    const hi = hiE.hi;     // outward on the high side
    if (lo > hi || lo === Number.POSITIVE_INFINITY || hi === Number.NEGATIVE_INFINITY)
        return Interval.NaI();                                  // not a valid interval
    return new Interval(lo, hi, pattern);
	}

// Make the library usable from Node.js as well (no effect in a browser)
if (typeof module !== "undefined" && module.exports) {
    module.exports = { Interval, parseInterval };
}
