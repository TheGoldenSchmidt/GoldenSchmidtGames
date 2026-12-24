// All see-through parts of the special attacks in one mesh (EffectBrush): vertex colour (linear, may exceed 1 for
// bloom) times a shape without textures. uv.xy runs from -1 to 1, uv.z picks the shape, uv.w is its seed or softness.
Shader "GSG/Effect"
{
    SubShader
    {
        Tags { "Queue"="Transparent+20" "RenderType"="Transparent" "RenderPipeline"="UniversalPipeline" "IgnoreProjector"="True" }
        Blend SrcAlpha OneMinusSrcAlpha
        ZWrite Off
        Cull Off

        Pass
        {
            Tags { "LightMode"="UniversalForward" }

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_fog
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes { float4 positionOS : POSITION; float4 color : COLOR; float4 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; float4 color : COLOR; float4 uv : TEXCOORD0; float fog : TEXCOORD1; };

            Varyings Vert(Attributes input)
            {
                Varyings o;
                o.positionCS = TransformObjectToHClip(input.positionOS.xyz);
                o.color = input.color;
                o.uv = input.uv;
                o.fog = ComputeFogFactor(o.positionCS.z);
                return o;
            }

            float Shape(float4 s)
            {
                if (s.z < 0.5) return 1.0;
                float r = length(s.xy);
                // A spot of light.
                if (s.z < 1.5) return (1.0 - smoothstep(0.0, 1.0, r)) * (1.0 - 0.35 * r);
                // A lumpy cloud, another one for every seed.
                if (s.z < 2.5)
                {
                    float2 p = s.xy; float k = s.w;
                    float lump = sin(p.x * 3.7 + k) * sin(p.y * 4.1 + k * 1.7) + 0.55 * sin(p.x * 8.3 - k * 2.1 + p.y * 3.0) * sin(p.y * 7.7 + k * 0.9);
                    return (1.0 - smoothstep(0.18, 0.86, r + 0.17 * lump)) * (1.0 - smoothstep(0.82, 1.0, r));
                }
                // A band with soft edges.
                return 1.0 - smoothstep(1.0 - s.w, 1.0, abs(s.x));
            }

            half4 Frag(Varyings i) : SV_Target
            {
                float a = saturate(i.color.a * Shape(i.uv));
                // Blending is linear here and in gamma in the preview the effects were approved in: dark veils need more cover.
                float light = saturate(dot(i.color.rgb, float3(0.3, 0.6, 0.1)) * 6.0);
                a = lerp(1.0 - (1.0 - a) * (1.0 - a), a, light);
                return half4(MixFog(i.color.rgb, i.fog), a);
            }
            ENDHLSL
        }
    }
    FallBack Off
}
