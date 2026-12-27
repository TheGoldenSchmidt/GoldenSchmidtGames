// Dark rock with glowing cracks (claws, anvil, shield of the Flammenteufel) and bodies that char and burn away: the
// surface of GSG/Toon turned by _Char into charred rock, by _Burn eaten away with a glowing rim. It shares the names of
// the toon properties, so a figure's own materials can be copied onto it. _Pour lets molten gold run down it from the head (needs the marks of Dismember.Mark), _PourCrack breaks and bleeds it. _SrcBlend/_DstBlend/_ZWrite make it see-through.
Shader "GSG/Ember"
{
    Properties
    {
        _BaseColor ("Grundfarbe", Color) = (1,1,1,1)
        _BaseMap ("Textur", 2D) = "white" {}
        _ShadowTint ("Schattenton", Color) = (0.42,0.36,0.72,1)
        _OutfitMap ("Kleidungsmaske", 2D) = "black" {}
        _OutfitColor ("Spielerfarbe", Color) = (0.9,0.36,0.4,1)
        _OutfitOn ("Maske aktiv", Float) = 0
        _Cutoff ("Alpha-Schnitt (0 = aus)", Range(0,1)) = 0
        _VertexColor ("Vertexfarben", Float) = 0
        [Enum(UnityEngine.Rendering.CullMode)] _Cull ("Seiten", Float) = 2
        _RockColor ("Fels", Color) = (0.07,0.043,0.03,1)
        [HDR] _CrackColor ("Glut", Color) = (1,0.35,0.06,1)
        _Heat ("Hitze", Float) = 1
        _Wide ("Breite der Risse", Range(0,1)) = 0.5
        _Scale ("Risse je Meter", Float) = 2.4
        _Skin ("Muster nach UV statt Lage", Float) = 0
        _Char ("Verkohlt", Range(0,1)) = 1
        _Burn ("Weggebrannt", Range(0,1.2)) = 0
        _Cover ("Deckung", Range(0,1)) = 1
        _Pour ("Flüssiges Gold bis Höhe (m, 100 = keines)", Float) = 100
        _GildColor ("Gold", Color) = (1,0.62,0.13,1)
        [HDR] _PourBlood ("Was aus den Sprüngen quillt", Color) = (0.15,0.003,0.005,1)
        _PourHeat ("Glut des Goldes", Range(0,1.5)) = 0
        _PourCrack ("Sprünge im Gold", Range(0,1)) = 0
        [Enum(UnityEngine.Rendering.BlendMode)] _SrcBlend ("Quelle", Float) = 1
        [Enum(UnityEngine.Rendering.BlendMode)] _DstBlend ("Ziel", Float) = 0
        _ZWrite ("Tiefe schreiben", Float) = 1
    }

    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

        CBUFFER_START(UnityPerMaterial)
            float4 _BaseColor;
            float4 _BaseMap_ST;
            float4 _ShadowTint;
            float4 _OutfitColor;
            float4 _RockColor;
            float4 _CrackColor;
            float _OutfitOn;
            float _Cutoff;
            float _VertexColor;
            float _Heat;
            float _Wide;
            float _Scale;
            float _Skin;
            float _Char;
            float _Burn;
            float _Cover;
            float4 _GildColor;
            float4 _PourBlood;
            float _Pour;
            float _PourHeat;
            float _PourCrack;
        CBUFFER_END

        TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
        TEXTURE2D(_GSGNoise); SAMPLER(sampler_GSGNoise);

        // Two samples of the noise on the rock (object space, metres) or on a body's own texture coordinates.
        float2 Rock(float3 p, float2 uv)
        {
            if (_Skin > .5) { float2 q = uv * _Scale; return float2(SAMPLE_TEXTURE2D(_GSGNoise, sampler_GSGNoise, q).r, SAMPLE_TEXTURE2D(_GSGNoise, sampler_GSGNoise, q * 1.7 + .37).r); }
            p *= _Scale;
            return float2(SAMPLE_TEXTURE2D(_GSGNoise, sampler_GSGNoise, p.xy * .5 + p.z * .21).r, SAMPLE_TEXTURE2D(_GSGNoise, sampler_GSGNoise, p.zy * .5 + p.x * .27 + .37).r);
        }
        // How far the fire is from this spot: below 0 it is gone.
        float Left(float2 rock) { return (rock.x * .6 + rock.y * .4) * .8 + .1 - _Burn; }
        // Distance to the border between two cells of a loose grid: the net of cracks in the gold.
        float3 Seat(float3 p) { return frac(sin(float3(dot(p, float3(127.1, 311.7, 74.7)), dot(p, float3(269.5, 183.3, 246.1)), dot(p, float3(113.5, 271.9, 124.6)))) * 43758.5453); }
        float Gaps(float3 p)
        {
            float3 c = floor(p), f = frac(p); float a = 8., b = 8.;
            for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++)
            {
                float3 o = float3(i, j, k); float d = length(o + Seat(c + o) - f);
                if (d < a) { b = a; a = d; } else if (d < b) b = d;
            }
            return b - a;
        }
        ENDHLSL

        Pass
        {
            Name "EmberForward"
            Tags { "LightMode"="UniversalForward" }
            Cull [_Cull]
            ZWrite [_ZWrite]
            Blend [_SrcBlend] [_DstBlend]

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile_fog
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            TEXTURE2D(_OutfitMap); SAMPLER(sampler_OutfitMap);

            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; float2 uv : TEXCOORD0; float4 mark : TEXCOORD3; float4 color : COLOR; };
            struct Varyings { float4 positionCS : SV_POSITION; float3 positionWS : TEXCOORD0; float3 normalWS : TEXCOORD1; float2 uv : TEXCOORD2; float3 rock : TEXCOORD3; float fog : TEXCOORD4; half3 vertexColor : TEXCOORD5; float4 mark : TEXCOORD6; };

            Varyings Vert(Attributes i)
            {
                Varyings o;
                VertexPositionInputs p = GetVertexPositionInputs(i.positionOS.xyz);
                o.positionCS = p.positionCS; o.positionWS = p.positionWS;
                o.normalWS = TransformObjectToWorldNormal(i.normalOS);
                o.uv = i.uv; o.rock = i.positionOS.xyz; o.mark = i.mark;
                o.vertexColor = lerp(half3(1, 1, 1), i.color.rgb, _VertexColor);
                o.fog = ComputeFogFactor(p.positionCS.z);
                return o;
            }

            half4 Frag(Varyings i, FRONT_FACE_TYPE face : FRONT_FACE_SEMANTIC) : SV_Target
            {
                half4 tex = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, TRANSFORM_TEX(i.uv, _BaseMap));
                if (_Cutoff > 0) clip(tex.a * _BaseColor.a - _Cutoff);
                float2 rock = Rock(i.rock, i.uv);
                float left = Left(rock);
                if (_Burn > 0) clip(left);
                half3 albedo = tex.rgb * _BaseColor.rgb * i.vertexColor;
                half shade = dot(albedo, half3(0.299, 0.587, 0.114));
                albedo = lerp(albedo, _OutfitColor.rgb * (0.55 + 0.9 * shade), SAMPLE_TEXTURE2D(_OutfitMap, sampler_OutfitMap, i.uv).r * _OutfitOn);

                // Gold runs down in tongues; behind its front the body is covered.
                float deep = -1., gap = 0.;
                if (_Pour < 50.)
                {
                    float around = atan2(i.mark.x, i.mark.z);
                    float runs = SAMPLE_TEXTURE2D_LOD(_GSGNoise, sampler_GSGNoise, float2(around * .32, i.mark.y * .16), 0).r * .7 + SAMPLE_TEXTURE2D_LOD(_GSGNoise, sampler_GSGNoise, float2(i.mark.x * 1.7 + .3, i.mark.z * 1.7 + i.mark.y * .1), 0).r * .3;
                    deep = i.mark.w - _Pour + (runs - .5) * .55;
                    if (deep > 0. && _PourCrack > 0.)
                    {
                        gap = 1. - smoothstep(.075 * _PourCrack, .075 * _PourCrack + .02, Gaps(i.mark.xyz * 6.));
                        gap = max(gap, .85 * _PourCrack * smoothstep(.62, .8, SAMPLE_TEXTURE2D_LOD(_GSGNoise, sampler_GSGNoise, float2(around * .9, i.mark.y * .35), 0).r));
                    }
                }
                float gilt = step(0., deep);
                albedo = lerp(albedo, lerp(_GildColor.rgb * (1. - .35 * saturate(_PourHeat)), _PourBlood.rgb, gap), gilt);

                float n = (rock.x + rock.y) * .5;
                // Charred in patches first, everywhere at the end.
                float coal = saturate((_Char * 1.7 - rock.y) * 3.) * step(.001, _Char);
                albedo = lerp(albedo, _RockColor.rgb * (.65 + .7 * rock.x), coal);

                float3 normal = normalize(i.normalWS); normal = IS_FRONT_VFACE(face, normal, -normal);
                Light light = GetMainLight(TransformWorldToShadowCoord(i.positionWS));
                float lit = saturate(dot(normal, light.direction)) * light.shadowAttenuation;
                float band = smoothstep(0.08, 0.13, lit) * 0.78 + smoothstep(0.62, 0.67, lit) * 0.22;
                half3 color = albedo * (lerp(_ShadowTint.rgb, light.color.rgb, band) + SampleSH(normal) * 0.35);

                float crack = 1. - smoothstep(0., .02 + .10 * _Wide, abs(n - .5)), ember = smoothstep(.62, .95, n);
                float3 glow = _CrackColor.rgb * (crack * crack * 2.4 + crack * .4 + ember * .5 * _Wide) + float3(1., .7, .22) * smoothstep(.75, 1., crack) * .8;
                color += glow * _Heat * coal;
                if (gilt > 0)
                {
                    // Polished: a hard highlight and a bright rim; the running edge glows, and everything while it is hot.
                    float3 view = normalize(GetWorldSpaceViewDir(i.positionWS)), middle = normalize(view + light.direction);
                    color += float3(1.2, .85, .4) * smoothstep(.86, .93, dot(normal, middle)) * (.35 + .65 * light.shadowAttenuation) * (1. - .6 * gap) + _GildColor.rgb * (pow(1. - saturate(dot(normal, view)), 2.5) * .9 + .16) * (1. - gap);
                    color += float3(1., .42, .07) * 1.4 * smoothstep(.10, 0., deep) + float3(.8, .19, .01) * _PourHeat * (.35 + .65 * smoothstep(.75, 0., deep));
                }
                // The rim of the fire that eats the body.
                if (_Burn > 0) color += float3(1., .32, .05) * 5. * (1. - smoothstep(0., .07, left)) + float3(1., .8, .4) * 4. * (1. - smoothstep(0., .02, left));
                return half4(MixFog(color, i.fog), _Cover);
            }
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode"="ShadowCaster" }
            ZWrite On ZTest LEqual ColorMask 0
            Cull [_Cull]

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"
            float3 _LightDirection;
            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; float2 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; float2 uv : TEXCOORD0; float3 rock : TEXCOORD1; };
            Varyings Vert(Attributes i)
            {
                Varyings o;
                o.positionCS = TransformWorldToHClip(ApplyShadowBias(TransformObjectToWorld(i.positionOS.xyz), TransformObjectToWorldNormal(i.normalOS), _LightDirection));
                o.positionCS = ApplyShadowClamping(o.positionCS);
                o.uv = i.uv; o.rock = i.positionOS.xyz;
                return o;
            }
            half4 Frag(Varyings i) : SV_Target
            {
                if (_Cutoff > 0) clip(SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, TRANSFORM_TEX(i.uv, _BaseMap)).a * _BaseColor.a - _Cutoff);
                if (_Burn > 0) clip(Left(Rock(i.rock, i.uv)));
                clip(_Cover - .6);
                return 0;
            }
            ENDHLSL
        }
    }
    FallBack Off
}
