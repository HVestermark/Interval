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
        if (typeof args[0] === "object" && args[0].constructor === Interval) return args[0];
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
    if(type==Interval._EMPTY) // Is EMPTY Interval?
        this.decoration=Interval._TRV;
    else
        this.decoration=Interval._COM;  // decoration flag according to IEEE1788 standard.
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
    return new Interval();   // your existing empty constructor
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
    if(a<Interval._th2)
        return x+a*Interval._c1074; 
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
	if(a<Interval._th2) 
        return x-a*Interval._c1074;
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
  if(Math.abs(a)>Interval._th) {an=a*Interval._c1;bn=b*Interval._c28p;} 
  else if(Math.abs(b)>Interval._th)   {an=a*Interval._c28p;bn=b*Interval._c1;} 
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
  y=errnew;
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

    const lo = this.inf();
    const hi = this.sup();

    if (typeof x === "number") {
        return lo <= x && x <= hi;
    } else { // x is interval-like
        const xlo = x.inf ? x.inf() : Math.min(x.left, x.right);
        const xhi = x.sup ? x.sup() : Math.max(x.left, x.right);
        return lo <= xlo && xhi <= hi;
    }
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
    // Open interval with identical bounds is empty
    if (this.left === this.right &&
        this.leftInclusive === 1 &&
        this.rightInclusive === 1)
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
	return new Interval(-this.right,-this.left);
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

    // Convert the interval to an array [low, high]
    let [left, right] = this.toArray();
    let result;
    if (left >= 0) 
        // The interval is entirely non-negative
        result= new Interval(left, right);
    else if (right < 0) 
        // The interval is entirely negative
        result=new Interval(-right, -left);
    else 
        // The interval spans both negative and positive numbers
        result=new Interval(0, Math.max(-left, right));
    // Maintain interval type and decoration
    result.intervaltype(this.intervaltype());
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
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI())
        return Interval.NaI();

    // Handle EMPTY interval first
	if (a.isEmpty()) return a;
	if (b.isEmpty()) return b;                     
	// Neither a or b is [EMPTY]
    let x= a.toArray(a);
    let y= b.toArray(b);
    let [xleft,errleft] = Interval._twosum(x[0],y[0]);
    let [xright,errright] = Interval._twosum(x[1],y[1]);
	// Any adjustment?
	if (errleft < 0)
		xleft=Math.pred(xleft);
	if (errright > 0)
		xright = Math.succ(xright);
    let result = new Interval(xleft,xright);
    // Compute interval type
    result.intervaltype(Interval._ComputeIntervalType(a.intervaltype(),b.intervaltype()));
    // Compute decoration
    let decoration=Math.min(a.intervaldecoration(),b.intervaldecoration());
    if(!Number.isFinite(xleft)&&!Number.isFinite(xright))
        decoration=Math.min(decoration,Interval._DAC);
    if(xleft!=0 && Math.abs(xleft)<Number.MIN_VALUE || xright!=0 && Math.abs(xright)<Number.MIN_VALUE)
        decoration=Math.min(decoration,Interval._TRV);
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
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI())
        return Interval.NaI();

    function multiply(x,y) 
	{
		let [res,err]= Interval._twoproduct(x, y); 
        let left=res;
        let right=res;
		if (err < 0)
			left = Math.pred(left);
		if (err > 0)
			right = Math.succ(right);
		return new Interval(left,right);
	};
    // Handle EMPTY interval first
	if (a.isEmpty()) return a;
	if (b.isEmpty()) return b;                     
	// Neither a or b is [EMPTY]
    let t1=multiply(a.left,b.right).toArray();
    let t2=multiply(a.left,b.left).toArray();
    let t3=multiply(a.right,b.left).toArray();
    let t4=multiply(a.right,b.right).toArray();
    let left=Math.min(t1[0], t2[0], t3[0], t4[0]);
    let right=Math.max(t1[1],t2[1],t3[1],t4[1]);
    let result=new Interval(left,right)
    // Compute interval type
    result.intervaltype(Interval._ComputeIntervalType(a.intervaltype(),b.intervaltype()));
    // Set decoration
	let decoration = Math.min(a.intervaldecoration(), b.intervaldecoration());
	// However if underflow or overflow then change it to DAC or TRV
	 if(!Number.isFinite(left)&&!Number.isFinite(right))
        decoration=Math.min(decoration,Interval._DAC);
    if(left!=0 && Math.abs(left)<Number.MIN_VALUE || right!=0 && Math.abs(right)<Number.MIN_VALUE)
        decoration=Math.min(decoration,Interval._TRV);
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
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    
    function inverse(y, wantUpper) {
    let result = 1.0 / y;
    // Preserve NaN/Infinity behavior
    if (!Number.isFinite(result) || Number.isNaN(result)) return result;
    // r = 1 - result*y
    const r = -Math.fma(result, y, -1);
    if (r === 0) return result; // exact
    if (y > 0) {
        // r > 0 => result too small, r < 0 => result too large
        if (wantUpper && r > 0) result = Math.succ(result);
        if (!wantUpper && r < 0) result = Math.pred(result);
    } else { // y < 0
        // sign flips: r > 0 => result too large, r < 0 => result too small
        if (wantUpper && r < 0) result = Math.succ(result);
        if (!wantUpper && r > 0) result = Math.pred(result);
    }
    return result;
    }

    // Handle EMPTY interval first
	if (a.isEmpty()) return a;
	if (b.isEmpty()) return b;                     
	// Neither a or b is [EMPTY]
    
    let result;
    let ba = b.toArray(); // [inf, sup]
    // If divisor includes 0, result is unbounded, degrade to TRV
    if (ba[0] <= 0 && ba[1] >= 0) {
        let result = new Interval(Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
        result.intervaltype(Interval._ComputeIntervalType(a.intervaltype(), b.intervaltype()));
        let decoration = Math.min(a.intervaldecoration(), b.intervaldecoration());
        decoration = Math.min(decoration, Interval._TRV);
        result.intervaldecoration(decoration);
        return result;
    }

   	// neither b.inf() or b.sup() is zero
    let left=inverse(ba[1],false);
    let right=inverse(ba[0],true);
    result=new Interval(left,right);
    result=Interval.mul(a,result);
    // Compute interval type
    result.intervaltype(Interval._ComputeIntervalType(a.intervaltype(),b.intervaltype()));
    // Set decoration
    let decoration = Math.min(a.intervaldecoration(), b.intervaldecoration());
    if(ba[0]<0 && ba[1]>0) // Division spans zero
        decoration=Math.min(decoration,Interval._TRV);
    result.intervaldecoration(decoration);
	return result;
}

//  do a % b function for intervals as 
// a-trunc(a/b)*b
 Interval.mod=function(a,b) {
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI())
        return Interval.NaI();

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
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (a.isNaI())
        return Interval.NaI();

    if(a.intervaltype()==Interval._EMPTY ) // Empty set?
        return new Interval();// Return the EMPTY interval 
    // Find leftinterval bound
    let left=a.inf();
    let right=a.sup();
    left*=left;
    right*= right;
    let resultleft=0;
    let resultright=Math.max(left,right);
    // Contained mo zero?
	if ( a.inf()>0  && a.sup()>0)
		resultleft=Math.min(left,right);
    
    let result=new Interval(resultleft,resultright);
    result.intervaldecoration(a.intervaldecoration());
    // However if underflow or overflow then change it to DAC or TRV
	if (!Number.isFinite(Math.abs(resultleft)) || !Number.isFinite(Math.abs(resultright)))
		result.intervaldecoration(Math.min(result.intervaldecoration(), Interval._DAC));
	 if(resultleft!=0 && Math.abs(resultleft)<Number.MIN_VALUE || resultright!=0 && Math.abs(resultright)<Number.MIN_VALUE)
        result.decoration(Math.min(result.decoration(),Interval._TRV));    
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
    // Convert to Interval if needed
    if (!(a instanceof Interval)) a = new Interval(a);
    if (!(b instanceof Interval)) b = new Interval(b);
    if (a.isNaI() || b.isNaI()) return false;
    if (a.isEmpty() && b.isEmpty()) return true;
    if (a.isEmpty() || b.isEmpty()) return false;
    return a.inf() === b.inf() &&
           a.sup() === b.sup() &&
           a.leftInclusive === b.leftInclusive &&
           a.rightInclusive === b.rightInclusive;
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
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
   	let [l,r]= x.toArray();
	let leftexp=Math.exp(l);
	let rightexp=Math.exp(r);

	// Directly handle the special cases with exact values
	if (l == 0) leftexp = 1; // e^0 = 1, exact
	else leftexp = Math.pred(leftexp); // Adjust unless it's a special case

	if (r == 0) rightexp = 1; // e^0 = 1, exact
	else rightexp = Math.succ(rightexp); // Adjust unless it's a special case

	// Create and return the interval from the calculated or adjusted values
	let result=new Interval(leftexp, rightexp); 
    // set the proper interval decoration
	result.intervaldecoration(x.intervaldecoration());
    if(!(Number.isFinite(rightexp) && Number.isFinite(leftexp)))
		result.intervaldecoration(Math.min(result.intervaldecoration(), Interval._DAC));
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
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
    let [l,r]=x.toArray();
	// Early return for intervals that start with negative or zero
	if ( r <= 0)
		return Interval.NaI(); // Entire interval is undefined for x <= 0

	// Initialize lower and upper with direct log calculations or -INFINITY for l <= 0
	let lower=(l <= 0) ? Number.NEGATIVE_INFINITY : Math.log(l);
	let upper=Math.log(r);

	// Apply shortcuts for well-known constants, adjusting for precision
	if (l == 1) lower = 0;
	else lower = Math.pred(lower); // Adjust for precision if not a shortcut value

	if (r == 1) upper = 0;
	else upper = Math.succ(upper); // Adjust for precision if not a shortcut value

	// Ensure lower is not mistakenly set to a non-NaN value when l <= 0
	if (l <= 0 && r > 0) 
		lower = Number.NEGATIVE_INFINITY;

	let result=new Interval(lower, upper); 
    // set the proper interval decoration
	result.intervaldecoration(x.intervaldecoration());
	if (x.inf() < 0) // was x original < 0 
		result.intervaldecoration(Math.min(result.intervaldecoration(), Interval._TRV));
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
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
     if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
    let [l,r]=x.toArray();
	// Early return for intervals that start with negative or zero
	if ( r <= 0)
		return Interval.NaI(); // Entire interval is undefined for x <= 0

	// Initialize lower and upper with direct log calculations or -INFINITY for l <= 0
	let lower=(l <= 0) ? Number.NEGATIVE_INFINITY : Math.log10(l);
	let upper=Math.log10(r);

	// Apply shortcuts for well-known constants, adjusting for precision
	if (l == 1) lower = 0;
	else lower = Math.pred(lower); // Adjust for precision if not a shortcut value

	if (r == 1) upper = 0;
	else upper = Math.succ(upper); // Adjust for precision if not a shortcut value

	// Ensure lower is not mistakenly set to a non-NaN value when l <= 0
	if (l <= 0 && r > 0) 
		lower = Number.NEGATIVE_INFINITY;

	let result=new Interval(lower, upper); 
    // set the proper interval decoration
	result.intervaldecoration(x.intervaldecoration());
	if (x.inf() < 0) // was x original < 0 
		result.intervaldecoration(Math.min(result.intervaldecoration(), Interval._TRV)); 
     return result;
}
 
/// @brief Power function for intervals: computes an enclosure of x^y.
///
/// Behavior:
/// - If x or y is NaI, returns NaI.
/// - If x is empty, returns the empty interval.
/// - If y is a point interval, uses a fast endpoint-based evaluation (pointpower).
/// - If y is an integer interval, evaluates x^yi and x^ys and returns the hull of the results.
/// - Otherwise falls back to x^y = exp(y * log(x)).
///
/// Notes:
/// - The fast path pointpower() uses Math.pow() on endpoints and applies a nextafter()
///   adjustment when endpoints are not integers, to reduce the risk of under-enclosure.
/// - The general path relies on Interval.log and Interval.exp and inherits their
///   domain handling and decoration rules (for example log(x) with x <= 0).
///
/// @param {Interval} x Base interval
/// @param {Interval} y Exponent interval
/// @returns {Interval} Interval enclosure of x^y
 // pow(x) interval function
 Interval.pow=function(x,y) {
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x); 
    if (!(y instanceof Interval)) y = new Interval(y);
    if (x.isNaI() || y.isNaI())
        return Interval.NaI();
 
    // x^y=exp(y*log(x)); 
	//return Interval.exp(Interval.mul(y,Interval.log(x))); 
    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
     
     // x is an interval, y is a double
     function pointpower(x,y) {
         // Check for special cases
         if(y==0) // Anything to thepower of 0 is 1
             return new Interval(1,1);
         let [l,r]=x.toArray();
         let lp=Math.pow(l, y);
         let rp=Math.pow(r, y);

        if (Math.floor(l) != l || Math.floor(r) != r)
        {	// if either is not an integer then we do not have an exact power
            lp = Math.nextafter(lp, (lp > 0) ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY);
            rp = Math.nextafter(rp, (rp > 0) ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
        }
        // else Both are integers => trust the result

        // Ensure correct interval ordering for the result
        return new Interval(Math.min(lp, rp), Math.max(lp, rp));
        }

	if (y.isPoint())	// is y a singleton interval?
		return pointpower(x, y.inf());
	if (x.isPoint())	// x is a point, y is an interval
	{
		// ??
	}
	// Both x and y are intervals
	let [yi,ys]=y.toArray();
	// if y is an integer?
	if (Math.floor(yi) == yi && Math.floor(ys) == ys)
	{ // raise to the power of an integer interval
		let lhs=pointpower(x, yi).toArray();
		let rhs=pointpower(x, ys).toArray();
		return new Interval(Math.min(lhs[0],rhs[0]), Math.max(lhs[1],rhs[1]));
	}

	// Otherwise do it the hard way
    let result=Interval.exp(Interval.mul(y,Interval.log(x))); 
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
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
    const pi = Math.PI;
    const twopi=2.0*pi;
    var l=x.leftinterval();
    var r=x.rightinterval(); 

	// If the interval width is >= 2pi, the sine function covers the full range [-1, 1]
	if (r - l >= twopi) 
		return new Interval(-1.0, 1.0);

	// Calculate sine values at the interval's endpoints
	const sin_l=Math.sin(l);
	const sin_r=Math.sin(r);

	// Check for critical points within the interval
	var sin_min=Math.min(sin_l, sin_r);
	var sin_max=Math.max(sin_l, sin_r);

	// Check passing critical ponts by normalizing l and r 
	l=l % twopi; // Normalize l within a single period
	r=l + (x.rightinterval()-x.leftinterval())%twopi; // Calculate r based on l and the interval width
	// Normalize angle to be within [0, 2*pi)
	if (l < 0)	l += twopi;
	if (r >= twopi)	r -= twopi;
	if (l <= 0.5*pi && 0.5*pi <= r) 
		sin_max = 1; // pi/2 is within interval
	if (l <= 1.5 * pi && 1.5 * pi <= r) 
		sin_min = -1; // 3*pi/2 is within interval

	// Established a safety interval around the result to ensure correct bound for the computation
	if (sin_min != -1  && sin_min != 0 )
		sin_min = Interval.pred(sin_min);
	if( sin_max != 1 && sin_max != 0 )
		sin_max= Interval.succ(sin_max);

	// Create and return the interval based on calculated min and max sine values
	let result = new Interval(sin_min, sin_max);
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
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
	const pi = Math.PI;
    const twopi=2*pi;
	var l=x.leftinterval();
    var r=x.rightinterval();
    
    // If the interval width is >= 2pi, the cos function covers the full range [-1, 1]
	if (r - l >= twopi)
		return new Interval(-1,1);

	// Calculate cosine values at the interval's endpoints
	const cos_l=Math.cos(l);
	const cos_r=Math.cos(r);

	// Check for critical points within the interval
    var cos_min=Math.min(cos_l, cos_r);
	var cos_max=Math.max(cos_l, cos_r);
	
	// Check passing critical ponts by normalizing l and r 
	l = l % twopi; // Normalize l within a single period
	r = l + (x.rightinterval()-x.leftinterval()) % twopi; // Calculate r based on l and the interval width
	// Normalize angles to be within [0, 2*pi)
	if (l < 0) 	l += twopi;
	if (r >= twopi)	r -= twopi;
	if (r<l) 
		cos_max = 1.0; // 0 or 2*pi is within interval
	if(l<=pi && r >= pi)
		cos_min = -1; // pi is within interval

	// Established a safety interval around the result to ensure correct bound for the computation
	if (cos_min != -1 && cos_min != 0 )
		cos_min = Interval.pred(cos_min);
	if (cos_max !=1 && cos_max != 0 )
		cos_max = Interval.succ(cos_max);

	// Create and return the interval based on calculated min and max cosine values
	let result= new Interval(cos_min, cos_max);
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
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
	const pi = Math.PI;
    const twopi=2*pi;
	var l=x.leftinterval() % twopi; // Normalize l within a single period
	var r=(l + (x.rightinterval() - x.leftinterval()))% twopi; // Calculate r based on l and the interval width
	
	// Normalize angles to be within [0, 2*pi)
	if (l < 0) l += twopi;
	if (r >= twopi) r -= twopi;

	// Check if the interval includes a vertical asymptote
	if (x.rightinterval() - x.leftinterval() >= pi || (Math.floor((l + 0.5*pi) / pi) != Math.floor((r + 0.5*pi ) / pi))) {
		// The function covers an entire period or crosses an asymptote, range is all real numbers
		return new Interval(Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
	}

	// Calculate tangent values at the interval's endpoints
	const tan_l=Math.tan(x.leftinterval());
	const tan_r=Math.tan(x.rightinterval());

	// Given the properties of tan(x), if the interval does not include an asymptote,
	// the minimum and maximum can be directly computed from the interval's endpoints.
	var tan_min=Math.min(tan_l, tan_r);
	var tan_max=Math.max(tan_l, tan_r);

	// Established a safety interval around the result to ensure correct bound for the computation
	if (tan_min != pi)
		tan_min = Interval.pred(tan_min);
	if (tan_max != pi)
		tan_max = Interval.succ(tan_max);

	// Create and return the interval based on calculated min and max tangent values
	let result=new Interval(tan_min, tan_max);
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
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
	// Check if the input interval exceeds the domain of arcsin
	if (x.leftinterval() < -1 || x.rightinterval() > 1)
    {
        // arcsin is undefined for values outside the interval[-1, 1]
		// return the empty interval and set decoration to ILL
		return Interval.NaI();
        }
	// Calculate arcsin values at the interval's endpoints
	const asin_l=Math.asin(x.leftinterval());
	const asin_r=Math.asin(x.rightinterval()); 

	// Ensure the interval is correctly oriented
	var asin_min=Math.min(asin_l, asin_r);
	var asin_max=Math.max(asin_l, asin_r);

	// Established a safety interval around the result to ensure correct bound for the computation
	asin_min = Interval.pred(asin_min);
	asin_max = Interval.succ(asin_max);

	// Since arcsin is monotonically increasing in its domain, we directly return the interval
	let result=new Interval(asin_min, asin_max);
    // set the proper interval decoration 
	result.intervaldecoration(x.intervaldecoration());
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
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
	// Check if the input interval exceeds the domain of arcsin
	if (x.leftinterval() < -1 || x.rightinterval() > 1)
        {// return the empty interval and set decoration to ILL
		return Interval.NaI();
        }
	// Calculate arcsin values at the interval's endpoints
	const acos_l=Math.acos(x.leftinterval());
	const acos_r=Math.acos(x.rightinterval()); 

	// Ensure the interval is correctly oriented
	var acos_min=Math.min(acos_l, acos_r);
	var acos_max=Math.max(acos_l, acos_r);

	// Established a safety interval around the result to ensure correct bound for the computation
	acos_min = Interval.pred(acos_min);
	acos_max = Interval.succ(acos_max);

	// Since arcsin is monotonically increasing in its domain, we directly return the interval
	let result=new Interval(acos_min, acos_max);
    // set the proper interval decoration 
	result.intervaldecoration(x.intervaldecoration());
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
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
	// Calculate arcsin values at the interval's endpoints
	const atan_l=Math.atan(x.leftinterval());
	const atan_r=Math.atan(x.rightinterval()); 

	// Ensure the interval is correctly oriented
	var atan_min=Math.min(atan_l, atan_r);
	var atan_max=Math.max(atan_l, atan_r);

	// Established a safety interval around the result to ensure correct bound for the computation
	atan_min = Interval.pred(atan_min);
	atan_max = Interval.succ(atan_max);

	// Since arcsin is monotonically increasing in its domain, we directly return the interval
	let result=new Interval(atan_min, atan_max);
    // set the proper interval decoration 
	result.intervaldecoration(x.intervaldecoration());
	return result;
}

/// @brief Two-argument arctangent atan2(y, x) for intervals.
///
/// Computes an enclosure of atan2(Y, X) for Y in y and X in x.
/// The implementation currently reduces to endpoint evaluation after converting
/// both operands to closed intervals via Interval.toClose().
///
/// Behavior:
/// - If x or y is NaI, returns NaI.
/// - If both x and y are point intervals, evaluates a scalar helper and returns its result.
/// - Otherwise evaluates combinations of endpoints to obtain a bounding interval.
///
/// Notes:
/// - The helper intervalatan2 implements quadrant corrections using:
///     atan2(y,x) = atan(y/x) adjusted by ±π when x < 0,
///     and ±π/2 when x == 0.
/// - The case x == 0 and y == 0 returns the empty interval (treated as undefined).
///
/// Decoration:
/// - This implementation does not currently propagate decorations from x and y.
///   If you want IEEE1788-style propagation, apply min(x.decoration, y.decoration)
///   and degrade to TRV for undefined subcases.
///
/// @param {Interval} y Y interval
/// @param {Interval} x X interval
/// @returns {Interval} Interval enclosure of atan2(y, x)
Interval.atan2=function(y,x)
	{
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (!(y instanceof Interval)) y = new Interval(y);
    if (x.isNaI() || y.isNaI())
        return Interval.NaI();

    var low,high,tx,ty;
	// x>0: atan2(y,x);
	// x<0&&y>=0: atan2(y,x)+pi
	// x<0&&y<0: atan2(y,x)-pi
	// x==0&&y>0: pi/2
	// x==0**y<0:-pi/2
	// x==0&&y==0: undefined
	function intervalatan2(y,x)
		{var pi=Interval.PI,u;
		if(x==0)
			{// x==0
			if(y==0)
				return new Interval(); // return undefined
			u=Interval.mul(pi,Interval(0.5));
				if(y<0) u=u.neg();
			}
		else // x !=0
			{u=Interval.atan(Interval.div(Interval(y),Interval(x)));
			if(x<0)
				if(y<0)
					u=Interval.sub(u,pi);
			 	else
					u=Interval.add(u,pi);
			}
		return u;
		}
	tx=Interval.toClose(x); ty=Interval.toClose(y);
	if(tx.leftinterval()==tx.rightinterval()) 
		if(ty.leftinterval()==ty.rightinterval()) return intervalatan2(ty.leftinterval(),tx.leftinterval());
	low=intervalatan2(ty.leftinterval(),tx.rightinterval()).leftinterval(); high=intervalatan2(ty.rightinterval(),tx.leftinterval()).rightinterval();
	return new Interval(low,high);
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
Interval.sinh=function(x) // Use the identity. sinh(x)=0.5*(exp(x)-1/exp(x))
	{   
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
     var e=Interval.exp(x);
	let result=Interval.mul(Interval(0.5),Interval.sub(e,Interval.div(Interval(1),e)));
    // set the proper interval decoration 
	result.intervaldecoration(x.intervaldecoration());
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
Interval.cosh=function(x) // Use the identity. cosh(x)=0.5*(exp(x)+1/exp(x))
	{
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
    var e=Interval.exp(x);
	let result=Interval.mul(Interval(0.5),Interval.add(e,Interval.div(Interval(1),e)));
     // set the proper interval decoration 
	result.intervaldecoration(x.intervaldecoration());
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
Interval.tanh=function(x) // Use the identity. tanh(x)=(exp(x)-1/exp(x))/(exp(x)+1/exp(x))=(exp(x)^2-1)/(exp(x)^2+1)
	{
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
    var e=Interval.exp(x); e=Interval.mul(e,e);
	let result=Interval.div(Interval.sub(e,Interval.one),Interval.add(e,Interval.one));
     // set the proper interval decoration 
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
Interval.asinh=function(x) // Use the identity. asinh(x)=Ln(x+sqrt(x^2+1))
	{  
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
	let result=Interval.log(Interval.add(x,Interval.sqrt(Interval.add(Interval.mul(x,x),Interval(1)))));
     // set the proper interval decoration 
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
Interval.acosh=function(x) // Use the identity. acosh(x)=Ln(x+sqrt(x^2-1))
	{ 
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
    if(x.leftinterval()<1) return new Interval.NaI();
	 let result=Interval.log(Interval.add(x,Interval.sqrt(Interval.sub(Interval.mul(x,x),Interval(1)))));
     // set the proper interval decoration 
	result.intervaldecoration(x.intervaldecoration());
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
Interval.atanh=function(x) // Use the identity. atanh(x)=0.5*Ln((1+x)/(1-x))
	{
    // Convert to Interval if needed
    if (!(x instanceof Interval)) x = new Interval(x);
    if (x.isNaI())
        return Interval.NaI();

    if(x.intervaltype()==0 ) // Empty interval?
        return new Interval();// Return the EMPTY interval
	if(x.leftinterval()<=-1||x.rightinterval()>=1) 
		return Interval.NaI(); 
	let result=Interval.mul(Interval(0.5),Interval.log(Interval.div(Interval.add(Interval.one,x),Interval.sub(Interval.one,x))));
     // set the proper interval decoration 
	result.intervaldecoration(x.intervaldecoration());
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
/// Supports:
///   - "0.1"
///   - "[0.1,0.2]"
///   - "(1e-3,2)"
///
/// Decimal literals are interpreted as exact rationals
/// and converted to tight IEEE754 enclosures using nextafter.
/// 
/// Invalid input yields NaI.
/// 
/// @param {string} s Interval string
/// @returns {Interval}
function parseInterval(s){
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
      // Remove leading zeros in intPart for cleanliness
      if (intPart === "") intPart = "0";
      if (fracPart === "") fracPart = "";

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
        const num = frac;
        const den = 1n << 1074n;
        return { sign, num, den };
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

      // handle sign
      if (a.sign !== b.sign) return a.sign < b.sign ? -1 : 1;
      // compare magnitudes: a.num/a.den ? b.num/b.den
      const left = a.num * b.den;
      const right = b.num * a.den;
      if (left === right) return 0;
      const mag = left < right ? -1 : 1;
      return a.sign < 0n ? -mag : mag;
    }

    function parseDecimalEnclosingInterval(s) {
      const x = parseFloat(s);

      // Propagate NaN and infinities as NaI, or handle per your policy
      if (Number.isNaN(x)) return { kind: "NaI" };
      if (!Number.isFinite(x)) return { kind: "Inf", x };

      const dec = decimalToRationalBigInt(s);
      if (dec.den === 0n && dec.num === 0n) return { kind: "NaI" }; // invalid decimal form
      const dbl = doubleToRationalBigInt(x);
      // Compare intended decimal to the exact value of the parsed double
      // target is dec.sign*dec.num/dec.den, parsed is dbl.sign*dbl.num/dbl.den
      const c = cmpSignedRational(dec, dbl);
      if (c === 0) {
        // exact
        return { kind: "Exact", lo: x, hi: x };
      }
      // Not exact: x is either below or above the intended decimal
      if (c > 0) {
        // intended decimal > parsed double x, so x is an under approximation
        return { kind: "Inexact", lo: x, hi: Math.nextafter(x, Number.POSITIVE_INFINITY) };
      } else { // c<0
        // intended decimal < parsed double x, so x is an over approximation
        return { kind: "Inexact", lo: Math.nextafter(x, Number.NEGATIVE_INFINITY), hi: x };
      }
    }
    
    // Regular expression to match and capture interval components
	const split_re=/^([\[\(]?)((?:[+-]?(?:[\d]+(?:\.[\d]*)?)|(?:\.[\d]+))(?:[eE][+-]?[\d]+)?)?(?:[,]((?:[+-]?(?:[\d]+(?:\.[\d]*)?)|(?:\.[\d]+))(?:[eE][+-]?[\d]+)?))?([\]\)]?)$/;
	s=s.replace(/[\s'_]+/g,"");  // Remove all white spaces and ' or _ separators from input string
    // Check if the input string matches the interval pattern
    if(split_re.test(s)==true) // Can it be split into lower and upper float numbers?
		{let ls,hs,lower,upper;
         let pattern = (RegExp.$1 === "" ? "[" : RegExp.$1) + (RegExp.$4 === "" ? "]" : RegExp.$4);
         ls=RegExp.$2; hs=RegExp.$3;
         lower = ls !== undefined && ls !== "" ? parseFloat(ls) : undefined;
         upper = hs !== undefined && hs !== "" ? parseFloat(hs) : undefined;
         // Return appropriate Interval objects based on parsed values
         if(lower==undefined&&upper==undefined)
            return new Interval();
         if(upper==undefined) // Singleton interval?
           { const enc = parseDecimalEnclosingInterval(ls);
            if (enc.kind === "NaI") return Interval.NaI();
            if(enc.lo>enc.hi)
                {console.log("Wrong");}
            let out = new Interval(enc.lo, enc.hi, "[]");
            out.intervaldecoration(enc.kind === "Exact" ? Interval._COM : Interval._DAC);
            return out;
           //return new Interval(lower,lower,pattern);
           }
        // Regular interval
        const loE = parseDecimalEnclosingInterval(ls);
        const hiE = parseDecimalEnclosingInterval(hs);
        if (loE.kind === "NaI" || hiE.kind === "NaI") return Interval.NaI();
        const lo = loE.lo;     // outward on the low side
        const hi = hiE.hi;     // outward on the high side
         if(lo>hi)
             {console.log("Wrong");}
        let result = new Interval(lo, hi, pattern);
        let deco = Interval._COM;
        if (loE.kind !== "Exact" || hiE.kind !== "Exact") 
            deco = Interval._DAC;
        result.intervaldecoration(deco);
        return result;
  		//return new Interval(lower,upper,pattern);
		}
	else
		return interval.NaI()
	}