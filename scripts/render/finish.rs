use std::io::{self, Read, Write};

fn smooth(source: &[u8], width: usize, stride: usize, spread: f32) -> Vec<u8> {
    let mut result = source.to_vec();
    let height = source.len() / (4 * width);
    let weights = [1.0, 4.0, 6.0, 4.0, 1.0];
    for (index, pixel) in result.chunks_exact_mut(4).enumerate() {
        if pixel[3] == 0 {
            pixel.fill(0);
            continue;
        }
        let mut total = [0.0; 3];
        let mut mass = 0.0;
        for (row, vertical) in weights.iter().enumerate() {
            let Some(north) = (index / width + row * stride).checked_sub(2 * stride) else {
                continue;
            };
            if north >= height {
                continue;
            }
            for (column, horizontal) in weights.iter().enumerate() {
                let Some(east) = (index % width + column * stride).checked_sub(2 * stride) else {
                    continue;
                };
                if east >= width {
                    continue;
                }
                let offset = (north * width + east) * 4;
                let neighbor = &source[offset..offset + 4];
                let mut distance = 0.0;
                for channel in 0..3 {
                    distance += (neighbor[channel] as f32 - pixel[channel] as f32).powi(2);
                }
                let similarity = (-distance / (6.0 * spread * spread)).exp();
                let weight = vertical * horizontal * similarity * neighbor[3] as f32;
                for channel in 0..3 {
                    total[channel] += weight * neighbor[channel] as f32;
                }
                mass += weight;
            }
        }
        for channel in 0..3 {
            pixel[channel] = (total[channel] / mass).round() as u8;
        }
    }
    result
}

fn main() -> io::Result<()> {
    let width = std::env::args()
        .nth(1)
        .and_then(|value| value.parse::<usize>().ok())
        .filter(|size| (1..=8192).contains(size))
        .expect("Usage: finish <square width> < input.rgba > output.rgba");
    let mut pixels = Vec::new();
    let size = width * width * 4;
    io::stdin().take(size as u64 + 1).read_to_end(&mut pixels)?;
    if pixels.len() != size {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Expected one square RGBA frame",
        ));
    }
    let first = smooth(&pixels, width, 1, 51.0);
    let final_frame = smooth(&first, width, 2, 20.0);
    io::stdout().write_all(&final_frame)
}
