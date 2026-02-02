# JavaScript Interval Arithmetic Library

A rigorous, IEEE 1788-compliant interval arithmetic library for JavaScript that provides guaranteed enclosure of real values with explicit handling of rounding errors, domain restrictions, and numerical reliability.

[![Version](https://img.shields.io/badge/version-2.04-blue.svg)](https://github.com/yourusername/integration-library)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![JavaScript](https://img.shields.io/badge/javascript-ES6+-yellow.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)

# License
This project is released under the MIT License (see LICENSE).

A commercial / sublicensing option is available for organizations or vendors that wish to obtain an alternative license permitting sale or sublicensing under different terms. For commercial licensing inquiries, please contact: https://www.hvks.com/license.html.

# External Resources
An external test bench is available at www.hvks.com/Numerical/Test/Interval.html for accuracy and performance testing.

Other JavaScript libraries can be found at https://www.hvks.com/Numerical/js.html

# Additional information is available at www.hvks.com

# Contact information
Email: hve@hvks.com  
Website: [www.hvks.com](https://www.hvks.com)
Email: hve@hvks.com  

## Overview

Unlike standard floating-point arithmetic which represents single approximate values, this library represents **ranges of values** that are mathematically guaranteed to contain exact results. Every operation produces an interval that encloses all rounding and approximation effects from finite-precision computation.
```javascript
// Standard JavaScript arithmetic (approximate)
0.1 + 0.2  // 0.30000000000000004 (no error indication)

// Interval arithmetic (guaranteed enclosure)
Interval(0.1).add(Interval(0.2))  
// [0.29999999999999993, 0.30000000000000004] (provably contains exact 0.3)
```

## Key Features

- **IEEE 1788-style interval decorations** (ILL, TRV, DEF, DAC, COM)
- **Directed rounding** with outward enclosure guarantees
- **Multiple interval types**: closed `[a,b]`, open `(a,b)`, half-open `[a,b)` or `(a,b]`
- **Proper handling of special cases**: empty intervals, entire intervals, NaI (Not an Interval)
- **Complete mathematical operations**: arithmetic, transcendental, trigonometric, hyperbolic
- **Exact decimal parsing** via tight enclosures
- **Improper interval support** for advanced numerical techniques

## Installation
```bash
npm install @hvks/interval
```

Or include directly in browser:
```html
<script src="Intervalbase.js"></script>
```

## Quick Start

### Basic Operations
```javascript
// Create intervals
const a = new Interval(3, 4);           // [3, 4]
const b = new Interval(1, 2);           // [1, 2]
const singleton = new Interval(5);      // [5, 5]
const empty = new Interval();           // Empty interval

// Arithmetic operations
Interval.add(a, b);      // [4, 6]
Interval.mul(a, b);      // [3, 8]
Interval.div(a, b);      // [1.5, 4]
Interval.sub(a, b);      // [1, 3]

// Transcendental functions
Interval.log(a);         // [1.0986122886681071, 1.3862943611198921]
Interval.exp(a);         // [20.085536923187497, 54.598150033144734]
Interval.sqrt(a);        // [1.7320508075688774, 2]
```

### Trigonometric Functions
```javascript
const x = new Interval(0.5, 0.6);

Interval.sin(x);         // [0.479425538604203, 0.5646424733950355]
Interval.cos(x);         // [0.8253356149096687, 0.8775825618903731]
Interval.tan(x);         // [0.5463024898437905, 0.6841368083416923]
```

### Interval Types
```javascript
// Closed interval [3, 4]
const closed = new Interval(3, 4, "[]");

// Open interval (3, 4)
const open = new Interval(3, 4, "()");

// Half-open intervals
const leftOpen = new Interval(3, 4, "(]");   // (3, 4]
const rightOpen = new Interval(3, 4, "[)");  // [3, 4)

// Convert between types
Interval.toClose(open);   // [3.0000000000000004, 3.9999999999999996]
Interval.toOpen(closed);  // (2.9999999999999996, 4.000000000000001)
```

### Parsing Decimal Input
```javascript
// parseInterval() creates tight enclosures of exact decimal values
const x = parseInterval("0.1");  
// Returns small interval enclosing the real 0.1
// (not the singleton [0.1] which would incorrectly suggest exactness)

parseInterval("[1.5, 2.7]");     // Parse interval notation
parseInterval("(3.14, 3.15)");   // Open interval
parseInterval("[1.2]");          // Point interval [1.2, 1.2]
```

## Core Concepts

### Interval Decorations (IEEE 1788)

Each interval carries a decoration describing its reliability:

- **ILL** (Ill-formed): Not an Interval (NaI)
- **TRV** (Trivial): No information, or empty
- **DEF** (Defined): Non-empty, defined result
- **DAC** (Defined and Continuous): Defined, continuous, non-empty
- **COM** (Common): Bounded, continuous, non-empty
```javascript
const x = new Interval(1, 2);
x.intervaldecoration();           // Returns Interval._COM
x.decorationToString();           // "COM: Common, Bounded and non Empty."
```

### Empty Intervals vs NaI

The library distinguishes between empty intervals (representing the empty set) and NaI (representing undefined operations):
```javascript
// Empty interval (valid mathematical concept)
const empty = new Interval();
empty.isEmpty();                  // true
empty.intervaldecoration();       // Interval._TRV

// NaI (Not an Interval - undefined result)
const nai = Interval.log(new Interval(-1));  // Log of negative number
nai.isNaI();                      // true
nai.intervaldecoration();         // Interval._ILL
```

### Improper Intervals

Unlike some libraries, this implementation **allows improper intervals** (where left > right):
```javascript
const improper = new Interval(4, 3);
improper.isImproper();            // true
improper.isProper();              // false
```

**Important**: Improper intervals are **not** empty intervals. This design choice:
- Supports correct directed rounding in intermediate computations
- Enables advanced techniques (Kaucher arithmetic, constraint solving)
- Separates semantic emptiness from representation

## API Reference

### Construction and Conversion
```javascript
new Interval(left, right, type, decoration)
Interval(value)                    // Conversion constructor
parseInterval(string)              // Parse from string
```

### Inspection Methods
```javascript
interval.inf()                     // Infimum (smallest value)
interval.sup()                     // Supremum (largest value)
interval.center()                  // Midpoint
interval.width()                   // Width (sup - inf)
interval.radius()                  // Half-width
interval.mag()                     // Largest absolute value
interval.mig()                     // Smallest absolute value
```

### Predicates
```javascript
interval.isEmpty()                 // Is empty interval?
interval.isEntire()                // Is [-∞, +∞]?
interval.isNaI()                   // Is Not an Interval?
interval.isPoint()                 // Is singleton [a, a]?
interval.isProper()                // Is left ≤ right?
interval.isImproper()              // Is left > right?
```

### Set Operations
```javascript
Interval.hull(a, b)                // Convex hull (always returns interval)
Interval.union(a, b)               // Set union (returns NaI if disjoint)
Interval.intersection(a, b)        // Set intersection
Interval.in(x)                     // Point membership test
Interval.interior(a, b)            // Interior test
Interval.precedes(a, b)            // Does a come entirely before b?
```

### Comparison Operations
```javascript
Interval.equal(a, b)
Interval.notequal(a, b)
Interval.less(a, b)
Interval.lessequal(a, b)
Interval.greater(a, b)
Interval.greaterequal(a, b)
```

### Arithmetic Operations
```javascript
Interval.add(a, b)                 // Addition
Interval.sub(a, b)                 // Subtraction
Interval.mul(a, b)                 // Multiplication
Interval.div(a, b)                 // Division
Interval.neg(a)                    // Negation
Interval.abs(a)                    // Absolute value
Interval.sqr(a)                    // Square (tighter than mul(a, a))
Interval.sqrt(a)                   // Square root
Interval.pow(a, b)                 // Power
```

### Transcendental Functions
```javascript
Interval.exp(x)                    // Exponential e^x
Interval.log(x)                    // Natural logarithm
Interval.log10(x)                  // Base-10 logarithm
```

### Trigonometric Functions
```javascript
Interval.sin(x)
Interval.cos(x)
Interval.tan(x)
Interval.asin(x)
Interval.acos(x)
Interval.atan(x)
Interval.atan2(y, x)
```

### Hyperbolic Functions
```javascript
Interval.sinh(x)
Interval.cosh(x)
Interval.tanh(x)
Interval.asinh(x)
Interval.acosh(x)
Interval.atanh(x)
```

### Mathematical Constants
```javascript
Interval.zero                      // [0, 0]
Interval.one                       // [1, 1]
Interval.E                         // [e, e] ≈ 2.718...
Interval.PI                        // [π, π] ≈ 3.14159...
Interval.LN2                       // [ln(2), ln(2)]
Interval.LN10                      // [ln(10), ln(10)]
Interval.SQRT2                     // [√2, √2]
```

### Formatting
```javascript
interval.toString(radix)           // Convert to string
interval.toFixed(digits)           // Fixed-point notation
interval.toExponential(digits)     // Exponential notation
interval.toPrecision(digits)       // Specified precision
```

## When to Use Interval Arithmetic

✅ **Use interval arithmetic when:**
- Correctness matters more than raw performance
- Results must be provably reliable
- Working near singularities or domain boundaries
- Debugging numerical instability
- Implementing verified algorithms

❌ **Don't use interval arithmetic when:**
- Performance-critical inner loops (millions of iterations)
- Algorithms requiring exact equality tests
- Real-time or latency-critical code
- Simple, well-conditioned problems where small errors are acceptable

## Mixing Scalar and Interval Code

For best results when combining standard JavaScript numbers with intervals:

### Converting Scalars to Intervals
```javascript
// For exact binary64 values (from computation)
const x = 3.5;
const ix = new Interval(x, x);     // Singleton interval

// For decimal literals (human input)
const iy = parseInterval("0.1");   // Tight enclosure of real 0.1
```

### Safe Patterns
```javascript
// ✅ Good: Keep operations in interval domain
const a = new Interval(3, 4);
const b = new Interval(1, 2);
const result = Interval.add(a, b);

// ❌ Bad: Don't extract and recompute without widening
const mid = a.center();
const approx = new Interval(Math.sin(mid));  // Lost guarantees!

// ✅ Good: Use interval operations
const correct = Interval.sin(a);
```

## Advanced Example
```javascript
// Compute log(x) using Taylor series (simplified from library)
function intervalLog(x) {
    if (x.sup() <= 0) return Interval.NaI;  // Domain error
    
    // z = (x - 1) / (x + 1)
    const z = Interval.div(
        Interval.sub(x, Interval.one),
        Interval.add(x, Interval.one)
    );
    
    // Taylor series: log(x) = 2(z + z³/3 + z⁵/5 + ...)
    let zn = z;
    const zsq = Interval.mul(z, z);
    let sum = z;
    
    for (let i = 3; i < 100; i += 2) {
        zn = Interval.mul(zn, zsq);
        const term = Interval.div(zn, new Interval(i));
        
        if (Interval.width(term) < 1e-16) break;
        
        sum = Interval.add(sum, term);
    }
    
    return Interval.mul(sum, new Interval(2));
}

const x = new Interval(2, 3);
const result = intervalLog(x);
console.log(result.toString());  // Guaranteed to contain ln(2) to ln(3)
```

## Polyfill Functions

The library provides polyfills for C++ standard library functions:
```javascript
Math.succ(x)        // Next representable number after x
Math.pred(x)        // Previous representable number before x
Math.nextafter(x, y)
Math.ldexp(x, exp)
Math.frexp(x)
Math.ipow(x, n)
Math.fma(x, y, z)   // Fused multiply-add
Number.EPSILON
```

## Documentation

Complete documentation is available in the [Interval.pdf](./Interval.pdf) file, including:
- Detailed design rationale
- IEEE 1788 compliance notes
- Complete API reference with examples
- Performance considerations
- Advanced usage patterns

## Testing

External test bench: [www.hvks.com/Numerical/Test/Interval.html](https://www.hvks.com/Numerical/Test/Interval.html)

## Other Libraries

Additional JavaScript numerical libraries: [www.hvks.com/Numerical/js.html](https://www.hvks.com/Numerical/js.html)

## License

This project is released under the [MIT License](LICENSE).

A commercial/sublicensing option is available for organizations or vendors that wish to obtain an alternative license permitting sale or sublicensing under different terms. For commercial licensing inquiries, please visit: [www.hvks.com/license.html](https://www.hvks.com/license.html)



## Contributing

Contributions are welcome! Please feel free to submit issues or pull requests.

## References

- IEEE Std 1788-2015: IEEE Standard for Interval Arithmetic
- [hvks.com Research Portfolio](https://www.hvks.com)

---

*For detailed mathematical foundations, implementation notes, and advanced usage, please refer to the comprehensive [Interval.pdf](./Interval.pdf) documentation.*
