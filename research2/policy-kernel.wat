(module
  (memory (export "memory") 128)
  (func (export "layer") (param $x i32) (param $weight i32) (param $bias i32)
      (param $out i32) (param $ni i32) (param $no i32) (param $sparse i32)
    (local $i i32) (local $j i32) (local $row i32) (local $a f32) (local $v v128)
    (memory.copy (local.get $out) (local.get $bias) (local.get $no))
    (loop $inputs
      (block $skip
        (if (local.get $sparse)
          (then
            (local.set $row (i32.add (local.get $weight) (i32.mul (local.get $no) (i32.load (local.get $x)))))
            (local.set $v (f32x4.splat (f32.const 1))))
          (else
            (local.set $a (f32.load (local.get $x)))
            (br_if $skip (f32.le (local.get $a) (f32.const 0)))
            (local.set $row (i32.add (local.get $weight) (i32.mul (local.get $i) (local.get $no))))
            (local.set $v (f32x4.splat (local.get $a)))))
        (local.set $j (i32.const 0))
        (loop $outputs
          (v128.store (i32.add (local.get $out) (local.get $j))
            (f32x4.add (v128.load (i32.add (local.get $out) (local.get $j)))
              (f32x4.mul (local.get $v) (v128.load (i32.add (local.get $row) (local.get $j))))))
          (local.set $j (i32.add (local.get $j) (i32.const 16)))
          (br_if $outputs (i32.lt_u (local.get $j) (local.get $no)))))
      (local.set $x (i32.add (local.get $x) (i32.const 4)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $inputs (i32.lt_u (local.get $i) (local.get $ni))))))
